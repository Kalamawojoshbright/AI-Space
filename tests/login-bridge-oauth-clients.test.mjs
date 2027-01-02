import test from "node:test";
import assert from "node:assert/strict";
import {
  registerPublicOAuthClient,
  validateClientMetadata,
  findOAuthClient,
  consumeOAuthRegistrationQuota
} from "../gateway/oauth-clients.js";

function fakeDb() {
  const rows = new Map();
  const limits = new Map();
  return {
    rows,
    limits,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              if (sql.includes("INSERT INTO oauth_clients")) {
                rows.set(args[0], {
                  client_id: args[0],
                  client_name: args[1],
                  client_uri: args[2],
                  redirect_uris_json: args[3],
                  grant_types_json: args[4],
                  response_types_json: args[5],
                  token_endpoint_auth_method: "none"
                });
              }
              return { meta: { changes: 1 } };
            },
            async first() {
              if (sql.includes("oauth_registration_limits")) {
                const [ipHash, windowStart] = args;
                const old = limits.get(ipHash);
                const next = {
                  window_start: windowStart,
                  attempts: old && old.window_start === windowStart ? old.attempts + 1 : 1
                };
                limits.set(ipHash, next);
                return { attempts: next.attempts };
              }
              if (sql.includes("FROM oauth_clients")) return rows.get(args[0]) || null;
              return null;
            }
          };
        }
      };
    }
  };
}

test("registers a public PKCE client with a random id and exact redirect list", async () => {
  const db = fakeDb();
  const result = await registerPublicOAuthClient(db, {
    client_name: "Claude Desktop",
    redirect_uris: ["https://claude.ai/api/mcp/auth_callback"]
  }, 100);
  assert.match(result.client_id, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(result.client_name, "Claude Desktop");
  assert.deepEqual(result.grant_types, ["authorization_code"]);
  assert.deepEqual(result.response_types, ["code"]);
  assert.equal(result.token_endpoint_auth_method, "none");
  assert.deepEqual(result.redirect_uris, ["https://claude.ai/api/mcp/auth_callback"]);
  assert.equal(db.rows.size, 1);
});

test("rejects redirects with unsafe schemes, credentials, fragments and duplicates", () => {
  for (const uri of [
    "http://example.com/callback",
    "https://user:pass@example.com/cb",
    "https://example.com/cb#fragment",
    "javascript:alert(1)"
  ]) {
    assert.throws(() => validateClientMetadata({ client_name: "Bad", redirect_uris: [uri] }), /redirect_uris/);
  }
  assert.throws(() => validateClientMetadata({
    client_name: "Bad",
    redirect_uris: ["https://a.example/cb", "https://a.example/cb"]
  }), /redirect_uris/);
});

test("rejects confidential clients and unsupported OAuth grants", () => {
  const base = { client_name: "Client", redirect_uris: ["https://client.example/callback"] };
  assert.throws(() => validateClientMetadata({ ...base, token_endpoint_auth_method: "client_secret_post" }), /public authorization-code/);
  assert.throws(() => validateClientMetadata({ ...base, grant_types: ["client_credentials"] }), /public authorization-code/);
  assert.throws(() => validateClientMetadata({ ...base, response_types: ["token"] }), /public authorization-code/);
});

test("rejects invalid client names and non-HTTPS client metadata URLs", () => {
  assert.throws(() => validateClientMetadata({ client_name: "", redirect_uris: ["https://client.example/cb"] }), /client_name/);
  assert.throws(() => validateClientMetadata({ client_name: "Bad\nName", redirect_uris: ["https://client.example/cb"] }), /client_name/);
  assert.throws(() => validateClientMetadata({
    client_name: "Client",
    client_uri: "http://client.example",
    redirect_uris: ["https://client.example/cb"]
  }), /client_uri/);
});

test("client lookup parses registered redirect metadata and fails closed on corrupt JSON", async () => {
  const db = fakeDb();
  const created = await registerPublicOAuthClient(db, {
    client_name: "Client",
    redirect_uris: ["https://client.example/cb"]
  }, 100);
  const found = await findOAuthClient(db, created.client_id);
  assert.equal(found.clientName, "Client");
  assert.deepEqual(found.redirectUris, ["https://client.example/cb"]);
  db.rows.get(created.client_id).redirect_uris_json = "{";
  assert.equal(await findOAuthClient(db, created.client_id), null);
});

test("registration quota is enforced in hourly windows using only an address hash", async () => {
  const db = fakeDb();
  for (let i = 0; i < 20; i++) assert.equal(await consumeOAuthRegistrationQuota(db, "203.0.113.10", 3601), true);
  assert.equal(await consumeOAuthRegistrationQuota(db, "203.0.113.10", 3601), false);
  assert.equal(await consumeOAuthRegistrationQuota(db, "203.0.113.10", 7201), true);
  assert.equal(db.limits.size, 1);
});

test("accepts a public client that explicitly registers rotating refresh tokens",()=>{
  const metadata=validateClientMetadata({
    client_name:"Claude MCP",
    redirect_uris:["https://claude.ai/api/mcp/auth_callback"],
    grant_types:["authorization_code","refresh_token"],
    response_types:["code"],
    token_endpoint_auth_method:"none"
  });
  assert.deepEqual(metadata.grantTypes,["authorization_code","refresh_token"]);
});
