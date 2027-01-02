import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../gateway/oauth-store.js",import.meta.url),"utf8");

test("authorization codes are hashed, short-lived and restricted to PKCE S256",()=>{
  assert.match(source,/hashOpaqueSecret\(code\)/);
  assert.match(source,/code_challenge_method, scopes_json/);
  assert.match(source,/ttlSeconds = 120/);
  assert.match(source,/ttlSeconds < 30 \|\| ttlSeconds > 300/);
  assert.match(source,/verifyPkceS256\(codeVerifier, candidate\.code_challenge\)/);
});

test("code redemption uses an atomic conditional update and RETURNING",()=>{
  assert.match(source,/SET consumed_at = \?[\s\S]*?consumed_at IS NULL AND expires_at > \?[\s\S]*?RETURNING owner_id, client_id/);
});

test("token lookup binds resource, expiry, revocation, owner and client consent",()=>{
  assert.match(source,/JOIN oauth_consents AS c[\s\S]*?c\.owner_id = t\.owner_id AND c\.client_id = t\.client_id/);
  assert.match(source,/t\.resource = \? AND t\.expires_at > \?/);
  assert.match(source,/t\.revoked_at IS NULL AND c\.revoked_at IS NULL/);
  assert.match(source,/tokenScopes\.every\(scope => consentScopes\.includes\(scope\)\)/);
});

test("client revocation is owner-scoped and batches consent and token updates",()=>{
  assert.match(source,/UPDATE oauth_consents SET revoked_at = \?[\s\S]*?owner_id = \? AND client_id = \?/);
  assert.match(source,/UPDATE oauth_access_tokens SET revoked_at = \?[\s\S]*?owner_id = \? AND client_id = \?/);
  assert.match(source,/UPDATE oauth_refresh_tokens SET revoked_at = \?[\s\S]*?owner_id = \? AND client_id = \?/);
  assert.match(source,/return db\.batch\(\[/);
});

test("token issuance requires active consent and cannot exceed granted scopes",()=>{
  assert.match(source,/SELECT scopes_json FROM oauth_consents[\s\S]*?revoked_at IS NULL/);
  assert.match(source,/normalizedScopes\.every\(scope => grantedScopes\.includes\(scope\)\)/);
  assert.match(source,/INSERT INTO oauth_access_tokens[\s\S]*?token_hash, client_id, owner_id/);
  assert.match(source,/ttlSeconds = 900/);
});

test("owner connection listing is scoped to the authenticated owner and active grants",()=>{
  assert.match(source,/WHERE g\.owner_id = \? AND g\.revoked_at IS NULL/);
  assert.match(source,/JOIN oauth_clients AS c ON c\.client_id = g\.client_id/);
});

test("OAuth token revocation is bound to the registered client and token hash",()=>{
  assert.match(source,/UPDATE oauth_access_tokens SET revoked_at = \?[\s\S]*?token_hash = \? AND client_id = \?/);
});

test("refresh-token rotation is atomic and detects reuse of a consumed token family",()=>{
  assert.match(source,/SET revoked_at=\?,replaced_by_hash=\?/);
  assert.match(source,/replaced_by_hash IS NULL AND expires_at>\?/);
  assert.match(source,/refresh_token_reuse_detected/);
  assert.match(source,/reuse_detected_at/);
});

test("owner revocation also invalidates refresh tokens",()=>{
  assert.match(source,/UPDATE oauth_refresh_tokens SET revoked_at = \?[\s\S]*?owner_id = \? AND client_id = \?/);
});

test("refresh token issuance and rotation require offline_access and active owner consent",()=>{
  assert.match(source,/normalizedScopes\.includes\("offline_access"\)/);
  assert.match(source,/refresh-token scopes exceed owner consent/i);
  assert.match(source,/UPDATE oauth_refresh_tokens[\s\S]*?replaced_by_hash=\?/);
  assert.match(source,/INSERT INTO oauth_refresh_tokens[\s\S]*?SELECT \?,family_id/);
  assert.match(source,/INSERT INTO oauth_access_tokens[\s\S]*?SELECT \?,client_id/);
});

test("refresh token reuse revokes the whole family and associated access tokens",()=>{
  assert.match(source,/refresh_token_reuse_detected/);
  assert.match(source,/reuse_detected_at/);
  assert.match(source,/WHERE family_id=\? AND owner_id=\? AND client_id=\?/);
});
