import { generateOpaqueSecret, hashOpaqueSecret, normalizeRequestedScopes, verifyPkceS256 } from "./oauth-security.js";

// D1-backed primitives. The caller must authenticate the human, validate consent,
// and supply the exact canonical MCP resource before calling these functions.
export async function storeAuthorizationCode(db, input) {
  if (!db?.prepare) throw new TypeError("A D1 database binding is required.");
  const { code, clientId, ownerId, redirectUri, codeChallenge, scopes, resource, now, ttlSeconds = 120 } = input || {};
  if (!code || !clientId || !ownerId || !redirectUri || !codeChallenge || !resource ||
      !Number.isSafeInteger(now) || !Number.isSafeInteger(ttlSeconds) || ttlSeconds < 30 || ttlSeconds > 300) {
    throw new TypeError("Authorization-code fields are incomplete or invalid.");
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) throw new TypeError("Only PKCE S256 challenges are accepted.");
  const normalizedScopes = normalizeRequestedScopes(scopes);
  const codeHash = await hashOpaqueSecret(code);
  await db.prepare(`
    INSERT INTO oauth_authorization_codes
      (code_hash, client_id, owner_id, redirect_uri, code_challenge,
       code_challenge_method, scopes_json, resource, created_at, expires_at, consumed_at)
    VALUES (?, ?, ?, ?, ?, 'S256', ?, ?, ?, ?, NULL)
  `).bind(codeHash, clientId, ownerId, redirectUri, codeChallenge,
    JSON.stringify(normalizedScopes), resource, now, now + ttlSeconds).run();
  return { expiresAt: now + ttlSeconds };
}

export async function redeemAuthorizationCode(db, input) {
  if (!db?.prepare) throw new TypeError("A D1 database binding is required.");
  const { code, clientId, redirectUri, resource, codeVerifier, now } = input || {};
  if (!code || !clientId || !redirectUri || !resource || !codeVerifier || !Number.isSafeInteger(now)) {
    throw new TypeError("Authorization-code redemption fields are incomplete.");
  }
  const codeHash = await hashOpaqueSecret(code);
  const candidate = await db.prepare(`
    SELECT code_hash, client_id, owner_id, redirect_uri, code_challenge,
           code_challenge_method, scopes_json, resource, expires_at
    FROM oauth_authorization_codes
    WHERE code_hash = ? AND client_id = ? AND redirect_uri = ?
      AND resource = ? AND consumed_at IS NULL AND expires_at > ?
    LIMIT 1
  `).bind(codeHash, clientId, redirectUri, resource, now).first();
  if (!candidate || candidate.code_challenge_method !== "S256" ||
      !await verifyPkceS256(codeVerifier, candidate.code_challenge)) return null;

  // This conditional UPDATE is the single-use gate. Concurrent redeemers may
  // both read the candidate, but only one can change consumed_at from NULL.
  return await db.prepare(`
    UPDATE oauth_authorization_codes
    SET consumed_at = ?
    WHERE code_hash = ? AND client_id = ? AND redirect_uri = ?
      AND resource = ? AND consumed_at IS NULL AND expires_at > ?
    RETURNING owner_id, client_id, scopes_json, resource, expires_at
  `).bind(now, codeHash, clientId, redirectUri, resource, now).first() || null;
}

export async function storeAccessToken(db, input) {
  if (!db?.prepare) throw new TypeError("A D1 database binding is required.");
  const { token, ownerId, clientId, scopes, resource, now, ttlSeconds = 900 } = input || {};
  if (!token || !ownerId || !clientId || !resource || !Number.isSafeInteger(now) ||
      !Number.isSafeInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 3600) {
    throw new TypeError("Access-token fields are incomplete or invalid.");
  }
  const normalizedScopes = normalizeRequestedScopes(scopes);
  const consent = await db.prepare(`
    SELECT scopes_json FROM oauth_consents
    WHERE owner_id = ? AND client_id = ? AND revoked_at IS NULL
      AND (expires_at IS NULL OR expires_at > ?)
    LIMIT 1
  `).bind(ownerId, clientId, now).first();
  if (!consent) throw new Error("No active owner consent exists for this client.");
  let grantedScopes;
  try { grantedScopes = normalizeRequestedScopes(JSON.parse(consent.scopes_json)); }
  catch { throw new Error("The stored consent record is invalid."); }
  if (!normalizedScopes.every(scope => grantedScopes.includes(scope))) {
    throw new Error("Requested token scopes exceed the owner's active consent.");
  }
  const tokenHash = await hashOpaqueSecret(token);
  const expiresAt = now + ttlSeconds;
  await db.prepare(`
    INSERT INTO oauth_access_tokens
      (token_hash, client_id, owner_id, scopes_json, resource, issued_at, expires_at, revoked_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
  `).bind(tokenHash, clientId, ownerId, JSON.stringify(normalizedScopes),
    resource, now, expiresAt).run();
  return { expiresAt };
}

export async function findActiveAccessToken(db, token, resource, now) {
  if (!db?.prepare) throw new TypeError("A D1 database binding is required.");
  if (!token || !resource || !Number.isSafeInteger(now)) return null;
  const tokenHash = await hashOpaqueSecret(token);
  const row = await db.prepare(`
    SELECT t.owner_id, t.client_id, t.scopes_json, t.resource, t.expires_at,
           c.scopes_json AS consent_scopes_json
    FROM oauth_access_tokens AS t
    JOIN oauth_consents AS c
      ON c.owner_id = t.owner_id AND c.client_id = t.client_id
    WHERE t.token_hash = ? AND t.resource = ? AND t.expires_at > ?
      AND t.revoked_at IS NULL AND c.revoked_at IS NULL
      AND (c.expires_at IS NULL OR c.expires_at > ?)
    LIMIT 1
  `).bind(tokenHash, resource, now, now).first();
  if (!row) return null;
  let tokenScopes, consentScopes;
  try {
    tokenScopes = normalizeRequestedScopes(JSON.parse(row.scopes_json));
    consentScopes = normalizeRequestedScopes(JSON.parse(row.consent_scopes_json));
  } catch {
    return null;
  }
  if (!tokenScopes.every(scope => consentScopes.includes(scope))) return null;
  return {
    ownerId: row.owner_id,
    clientId: row.client_id,
    scopes: tokenScopes,
    resource: row.resource,
    expiresAt: row.expires_at
  };
}

export async function revokeClientAccess(db, ownerId, clientId, now) {
  if (!db?.batch || !db?.prepare) throw new TypeError("A D1 database binding is required.");
  if (!ownerId || !clientId || !Number.isSafeInteger(now)) {
    throw new TypeError("Owner, client and revocation time are required.");
  }
  return db.batch([
    db.prepare(`UPDATE oauth_consents SET revoked_at = ?
      WHERE owner_id = ? AND client_id = ? AND revoked_at IS NULL`)
      .bind(now, ownerId, clientId),
    db.prepare(`UPDATE oauth_access_tokens SET revoked_at = ?
      WHERE owner_id = ? AND client_id = ? AND revoked_at IS NULL`)
      .bind(now, ownerId, clientId),
    db.prepare(`INSERT INTO oauth_audit_events
      (event_id, owner_id, client_id, event_type, details_json, created_at)
      VALUES (?, ?, ?, 'owner_revoked_client', '{}', ?)`)
      .bind(generateOpaqueSecret(24), ownerId, clientId, now)
  ]);
}

export async function grantOAuthConsent(db, { ownerId, clientId, scopes, purpose, now }) {
  if (!db?.prepare || !ownerId || !clientId || typeof purpose !== "string" ||
      !purpose.trim() || purpose.length > 500 || !Number.isSafeInteger(now)) {
    throw new TypeError("Consent fields are incomplete or invalid.");
  }
  const normalizedScopes = normalizeRequestedScopes(scopes);
  await db.prepare(`
    INSERT INTO oauth_consents
      (owner_id, client_id, scopes_json, purpose, granted_at, expires_at, revoked_at)
    VALUES (?, ?, ?, ?, ?, NULL, NULL)
    ON CONFLICT(owner_id, client_id) DO UPDATE SET
      scopes_json = excluded.scopes_json,
      purpose = excluded.purpose,
      granted_at = excluded.granted_at,
      expires_at = NULL,
      revoked_at = NULL
  `).bind(ownerId, clientId, JSON.stringify(normalizedScopes), purpose.trim(), now).run();
  return normalizedScopes;
}

export async function revokeOAuthAccessToken(db, token, clientId, now) {
  if (!db?.prepare || typeof token !== "string" || token.length < 32 ||
      token.length > 256 || !clientId || !Number.isSafeInteger(now)) return false;
  const tokenHash = await hashOpaqueSecret(token);
  await db.prepare(`
    UPDATE oauth_access_tokens SET revoked_at = ?
    WHERE token_hash = ? AND client_id = ? AND revoked_at IS NULL
  `).bind(now, tokenHash, clientId).run();
  return true;
}

export async function listOwnerOAuthConnections(db, ownerId, now = Math.floor(Date.now()/1000)) {
  if (!db?.prepare || !ownerId || !Number.isSafeInteger(now)) throw new TypeError("An authenticated owner, D1 binding and valid time are required.");
  const result = await db.prepare(`
    SELECT c.client_id, c.client_name, c.client_uri, g.scopes_json, g.granted_at
    FROM oauth_consents AS g
    JOIN oauth_clients AS c ON c.client_id = g.client_id
    WHERE g.owner_id = ? AND g.revoked_at IS NULL
      AND (g.expires_at IS NULL OR g.expires_at > ?)
    ORDER BY g.granted_at DESC
    LIMIT 100
  `).bind(ownerId, now).all();
  return (result?.results || []).map(row => {
    let scopes=[];
    try { scopes=normalizeRequestedScopes(JSON.parse(row.scopes_json)); } catch {}
    return {clientId:row.client_id,clientName:row.client_name,clientUri:row.client_uri,scopes,grantedAt:row.granted_at};
  });
}
