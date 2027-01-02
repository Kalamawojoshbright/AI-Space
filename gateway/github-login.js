import { generateOpaqueSecret, hashOpaqueSecret } from "./oauth-security.js";

const GITHUB_AUTHORIZE = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN = "https://github.com/login/oauth/access_token";
const GITHUB_USER = "https://api.github.com/user";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

function safeCallbackUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash && url.pathname === "/auth/github/callback";
  } catch { return false; }
}

function safeReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") ||
      value.startsWith("//") || value.includes("\\") ||
      value.includes("\r") || value.includes("\n")) return "/";
  try {
    const parsed = new URL(value, "https://ai-space.invalid");
    return parsed.origin === "https://ai-space.invalid" ? parsed.pathname + parsed.search : "/";
  } catch { return "/"; }
}

export async function startGitHubLogin(db, { clientId, callbackUrl, returnPath = "/", now, fetchImpl = fetch }) {
  if (!db?.prepare || !clientId || !safeCallbackUrl(callbackUrl) || !Number.isSafeInteger(now)) {
    throw new TypeError("GitHub login configuration or D1 binding is missing.");
  }
  await db.prepare("DELETE FROM github_oauth_states WHERE expires_at <= ?").bind(now).run();
  const state = generateOpaqueSecret();
  const stateHash = await hashOpaqueSecret(state);
  const expiresAt = now + 600;
  await db.prepare(`
    INSERT INTO github_oauth_states (state_hash, return_path, created_at, expires_at, consumed_at)
    VALUES (?, ?, ?, ?, NULL)
  `).bind(stateHash, safeReturnPath(returnPath), now, expiresAt).run();

  const authorizationUrl = new URL(GITHUB_AUTHORIZE);
  authorizationUrl.searchParams.set("client_id", clientId);
  authorizationUrl.searchParams.set("redirect_uri", callbackUrl);
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("scope", "read:user");
  authorizationUrl.searchParams.set("allow_signup", "false");
  return { authorizationUrl: authorizationUrl.href, expiresAt };
}

export async function completeGitHubLogin(db, {
  state, code, clientId, clientSecret, callbackUrl, now, fetchImpl = fetch
}) {
  if (!db?.prepare || !state || state.length > 128 || !code || code.length > 1024 || !clientId || !clientSecret || !safeCallbackUrl(callbackUrl) ||
      !Number.isSafeInteger(now)) throw new TypeError("GitHub callback configuration or parameters are incomplete.");

  const stateHash = await hashOpaqueSecret(state);
  const stateRow = await db.prepare(`
    UPDATE github_oauth_states SET consumed_at = ?
    WHERE state_hash = ? AND consumed_at IS NULL AND expires_at > ?
    RETURNING return_path
  `).bind(now, stateHash, now).first();
  if (!stateRow) throw new Error("GitHub sign-in state is invalid, expired or already used.");

  const tokenResponse = await fetchImpl(GITHUB_TOKEN, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: callbackUrl })
  });
  if (!tokenResponse.ok) throw new Error("GitHub token exchange failed.");
  const tokenData = await tokenResponse.json();
  if (typeof tokenData.access_token !== "string" || !tokenData.access_token ||
      tokenData.error) throw new Error("GitHub did not return a valid sign-in token.");

  const userResponse = await fetchImpl(GITHUB_USER, {
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${tokenData.access_token}`, "x-github-api-version": "2022-11-28", "user-agent": "AI-Space-Login-Bridge" }
  });
  if (!userResponse.ok) throw new Error("GitHub identity lookup failed.");
  const user = await userResponse.json();
  if ((typeof user.id !== "number" && typeof user.id !== "string") ||
      !Number.isSafeInteger(Number(user.id)) || Number(user.id) <= 0 ||
      typeof user.login !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(user.login)) {
    throw new Error("GitHub returned an invalid account identity.");
  }

  const subject = String(user.id);
  const ownerId = generateOpaqueSecret(24);
  await db.prepare(`
    INSERT OR IGNORE INTO aispace_owners
      (owner_id, identity_issuer, identity_subject, display_name, created_at)
    VALUES (?, 'https://github.com', ?, ?, ?)
  `).bind(ownerId, subject, user.login, now).run();
  const owner = await db.prepare(`
    SELECT owner_id FROM aispace_owners
    WHERE identity_issuer = 'https://github.com' AND identity_subject = ?
    LIMIT 1
  `).bind(subject).first();
  if (!owner?.owner_id) throw new Error("Could not establish the AI Space owner identity.");

  const sessionToken = generateOpaqueSecret();
  const sessionHash = await hashOpaqueSecret(sessionToken);
  const expiresAt = now + SESSION_TTL_SECONDS;
  await db.prepare(`
    INSERT INTO owner_sessions (session_hash, owner_id, created_at, expires_at, revoked_at)
    VALUES (?, ?, ?, ?, NULL)
  `).bind(sessionHash, owner.owner_id, now, expiresAt).run();

  return {
    ownerId: owner.owner_id,
    displayName: user.login,
    sessionToken,
    expiresAt,
    returnPath: safeReturnPath(stateRow.return_path)
  };
}

export async function findOwnerSession(db, sessionToken, now) {
  if (!db?.prepare || typeof sessionToken !== "string" || !Number.isSafeInteger(now)) return null;
  const sessionHash = await hashOpaqueSecret(sessionToken);
  const row = await db.prepare(`
    SELECT s.owner_id, s.expires_at, o.display_name
    FROM owner_sessions AS s
    JOIN aispace_owners AS o ON o.owner_id = s.owner_id
    WHERE s.session_hash = ? AND s.expires_at > ? AND s.revoked_at IS NULL
    LIMIT 1
  `).bind(sessionHash, now).first();
  return row ? { ownerId: row.owner_id, displayName: row.display_name, expiresAt: row.expires_at } : null;
}

export async function revokeOwnerSession(db, sessionToken, now) {
  if (!db?.prepare || typeof sessionToken !== "string" || !Number.isSafeInteger(now)) return false;
  const sessionHash = await hashOpaqueSecret(sessionToken);
  const result = await db.prepare(`
    UPDATE owner_sessions SET revoked_at = ?
    WHERE session_hash = ? AND revoked_at IS NULL
  `).bind(now, sessionHash).run();
  return Boolean(result?.meta?.changes);
}

export const GITHUB_LOGIN_SESSION_TTL_SECONDS = SESSION_TTL_SECONDS;
