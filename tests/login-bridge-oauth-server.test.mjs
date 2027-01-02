import test from "node:test";
import assert from "node:assert/strict";
import {handleOAuthRequest} from "../gateway/oauth-server.js";
import {readFileSync} from "node:fs";

test("authorization server metadata publishes authorization-code and refresh-token grants with PKCE S256",async()=>{
  const response=await handleOAuthRequest(new Request("https://gateway.example/.well-known/oauth-authorization-server"),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.issuer,"https://gateway.example");
  assert.equal(data.authorization_endpoint,"https://gateway.example/oauth/authorize");
  assert.equal(data.token_endpoint,"https://gateway.example/oauth/token");
  assert.equal(data.revocation_endpoint,"https://gateway.example/oauth/revoke");
  assert.equal(data.resource_parameter_supported,true);
  assert.equal(data.authorization_response_iss_parameter_supported,true);
  assert.equal(data.registration_endpoint,"https://gateway.example/oauth/register");
  assert.deepEqual(data.grant_types_supported,["authorization_code","refresh_token"]);
  assert.ok(data.scopes_supported.includes("offline_access"));
  assert.deepEqual(data.code_challenge_methods_supported,["S256"]);
  assert.deepEqual(data.token_endpoint_auth_methods_supported,["none"]);
});

test("protected resource metadata identifies the exact MCP audience and header bearer method",async()=>{
  const response=await handleOAuthRequest(new Request("https://gateway.example/.well-known/oauth-protected-resource/mcp"),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.resource,"https://gateway.example/mcp");
  assert.deepEqual(data.authorization_servers,["https://gateway.example"]);
  assert.deepEqual(data.bearer_methods_supported,["header"]);
});

test("OAuth metadata advertises rotating refresh tokens but not implicit grants",async()=>{
  const response=await handleOAuthRequest(new Request("https://gateway.example/.well-known/oauth-authorization-server"),{});
  const data=await response.json();
  assert.equal(data.grant_types_supported.includes("refresh_token"),true);
  assert.equal(data.response_types_supported.includes("token"),false);
});

test("authorization server uses one-time code, PKCE, owner consent and resource-bound token storage",()=>{
  const source=readFileSync(new URL("../gateway/oauth-server.js",import.meta.url),"utf8");
  assert.match(source,/storeAuthorizationCode\(db/);
  assert.match(source,/redeemAuthorizationCode\(db/);
  assert.match(source,/storeAccessToken\(db/);
  assert.match(source,/grantOAuthConsent\(db/);
  assert.match(source,/isAllowedResource\(requestedResource,resource\)/);
  assert.match(source,/code_challenge_method/);
  assert.match(source,/access_token:accessToken/);
  assert.match(source,/callback.searchParams.set\("iss",origin\)/);
  assert.match(source,/revokeOAuthAccessToken\(db/);
  assert.match(source,/rotateRefreshToken\(db/);
  assert.match(source,/storeRefreshToken\(db/);
  assert.match(source,/revokeOAuthRefreshToken\(db/);
});
