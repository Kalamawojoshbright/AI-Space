import { generateOpaqueSecret, validateRedirectUri, sha256Base64Url } from "./oauth-security.js";

function safeClientUri(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch { return false; }
}

export function validateClientMetadata(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Client metadata must be a JSON object.");
  }
  const clientName = typeof input.client_name === "string" ? input.client_name.trim() : "";
  if (!clientName || clientName.length > 160 || /[\u0000-\u001f\u007f]/.test(clientName)) {
    throw new TypeError("client_name must contain 1–160 printable characters.");
  }
  const redirectUris = input.redirect_uris;
  if (!Array.isArray(redirectUris) || redirectUris.length < 1 || redirectUris.length > 10 ||
      new Set(redirectUris).size !== redirectUris.length ||
      redirectUris.some(uri => !validateRedirectUri(uri, [uri]))) {
    throw new TypeError("redirect_uris must contain 1–10 unique HTTPS or localhost callback URLs.");
  }
  const grantTypes = input.grant_types ?? ["authorization_code"];
  const responseTypes = input.response_types ?? ["code"];
  const authMethod = input.token_endpoint_auth_method ?? "none";
  if (!Array.isArray(grantTypes) || grantTypes.length < 1 || grantTypes.length > 2 ||
      !grantTypes.includes("authorization_code") ||
      grantTypes.some(grant => !["authorization_code","refresh_token"].includes(grant)) ||
      new Set(grantTypes).size !== grantTypes.length ||
      !Array.isArray(responseTypes) || responseTypes.length !== 1 || responseTypes[0] !== "code" ||
      authMethod !== "none") {
    throw new TypeError("Only public authorization-code clients with optional refresh-token rotation are supported.");
  }
  const clientUri = safeClientUri(input.client_uri);
  if (clientUri === false) throw new TypeError("client_uri must be a valid HTTPS URL.");
  return {
    clientName,
    redirectUris,
    grantTypes,
    responseTypes,
    tokenEndpointAuthMethod: "none",
    clientUri
  };
}

export async function registerPublicOAuthClient(db, metadata, now) {
  if (!db?.prepare || !Number.isSafeInteger(now)) throw new TypeError("D1 and a valid registration time are required.");
  const client = validateClientMetadata(metadata);
  const clientId = generateOpaqueSecret();
  await db.prepare(`
    INSERT INTO oauth_clients
      (client_id, client_name, client_uri, redirect_uris_json, grant_types_json,
       response_types_json, token_endpoint_auth_method, registration_source, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'none', 'dynamic', ?)
  `).bind(clientId, client.clientName, client.clientUri,
    JSON.stringify(client.redirectUris), JSON.stringify(client.grantTypes),
    JSON.stringify(client.responseTypes), now).run();
  return {
    client_id: clientId,
    client_id_issued_at: now,
    client_name: client.clientName,
    ...(client.clientUri ? { client_uri: client.clientUri } : {}),
    redirect_uris: client.redirectUris,
    grant_types: client.grantTypes,
    response_types: client.responseTypes,
    token_endpoint_auth_method: "none"
  };
}

export async function findOAuthClient(db, clientId) {
  if (!db?.prepare || typeof clientId !== "string" || clientId.length > 128) return null;
  const row = await db.prepare(`
    SELECT client_id, client_name, client_uri, redirect_uris_json, grant_types_json,
           response_types_json, token_endpoint_auth_method
    FROM oauth_clients WHERE client_id = ? LIMIT 1
  `).bind(clientId).first();
  if (!row) return null;
  try {
    const redirectUris = JSON.parse(row.redirect_uris_json);
    const grantTypes = JSON.parse(row.grant_types_json);
    const responseTypes = JSON.parse(row.response_types_json);
    if (!Array.isArray(redirectUris) || !Array.isArray(grantTypes) || !Array.isArray(responseTypes) ||
        row.token_endpoint_auth_method !== "none") return null;
    return {
      clientId: row.client_id,
      clientName: row.client_name,
      clientUri: row.client_uri,
      redirectUris,
      grantTypes,
      responseTypes
    };
  } catch { return null; }
}

export async function consumeOAuthRegistrationQuota(db, clientAddress, now, limit = 20) {
  if (!db?.prepare || typeof clientAddress !== "string" || !clientAddress ||
      clientAddress.length > 128 || !Number.isSafeInteger(now) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new TypeError("A D1 binding, client address and valid rate limit are required.");
  }
  const ipHash = await sha256Base64Url(clientAddress);
  const windowStart = Math.floor(now / 3600) * 3600;
  const row = await db.prepare(`
    INSERT INTO oauth_registration_limits (ip_hash, window_start, attempts)
    VALUES (?, ?, 1)
    ON CONFLICT(ip_hash) DO UPDATE SET
      window_start = CASE
        WHEN oauth_registration_limits.window_start <> excluded.window_start THEN excluded.window_start
        ELSE oauth_registration_limits.window_start
      END,
      attempts = CASE
        WHEN oauth_registration_limits.window_start <> excluded.window_start THEN 1
        ELSE oauth_registration_limits.attempts + 1
      END
    RETURNING attempts
  `).bind(ipHash, windowStart).first();
  return Boolean(row && row.attempts <= limit);
}
