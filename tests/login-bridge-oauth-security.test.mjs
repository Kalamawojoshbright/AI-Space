import test from "node:test";
import assert from "node:assert/strict";
import {
  generateOpaqueSecret,
  hashOpaqueSecret,
  sha256Base64Url,
  verifyPkceS256,
  validateRedirectUri,
  normalizeRequestedScopes,
  isAllowedResource
} from "../gateway/oauth-security.js";

test("opaque secrets use cryptographic randomness and have sufficient entropy",()=>{
  const secret=generateOpaqueSecret();
  assert.match(secret,/^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(secret,generateOpaqueSecret());
  assert.throws(()=>generateOpaqueSecret(16),/between 32 and 64/);
});

test("opaque secret hashes are stable and never equal the raw secret",async()=>{
  const secret=generateOpaqueSecret();
  const hash=await hashOpaqueSecret(secret);
  assert.equal(hash,await hashOpaqueSecret(secret));
  assert.notEqual(hash,secret);
  assert.equal(hash.length,43);
  await assert.rejects(()=>hashOpaqueSecret("short"),/invalid length/);
});

test("PKCE S256 verifier matches only its corresponding challenge",async()=>{
  const verifier=generateOpaqueSecret();
  const challenge=await sha256Base64Url(verifier);
  assert.equal(await verifyPkceS256(verifier,challenge),true);
  assert.equal(await verifyPkceS256(verifier+"x",challenge),false);
  assert.equal(await verifyPkceS256("short",challenge),false);
  assert.equal(await verifyPkceS256(verifier,"plain"),false);
});

test("redirect URI validation requires exact registration and safe URI form",()=>{
  const allowed=["https://claude.ai/api/mcp/auth_callback","http://localhost:4321/callback"];
  assert.equal(validateRedirectUri(allowed[0],allowed),true);
  assert.equal(validateRedirectUri(allowed[1],allowed),true);
  assert.equal(validateRedirectUri("https://claude.ai/other",allowed),false);
  assert.equal(validateRedirectUri("https://user:pass@claude.ai/api/mcp/auth_callback",["https://user:pass@claude.ai/api/mcp/auth_callback"]),false);
  assert.equal(validateRedirectUri("https://claude.ai/callback#fragment",["https://claude.ai/callback#fragment"]),false);
  assert.equal(validateRedirectUri("http://example.com/callback",["http://example.com/callback"]),false);
});

test("scope requests are allowlisted, deduplicated and normalized",()=>{
  assert.deepEqual(normalizeRequestedScopes("tools:read workspace:read tools:read"),["tools:read","workspace:read"]);
  assert.deepEqual(normalizeRequestedScopes("offline_access workspace:read"),["offline_access","workspace:read"]);
  assert.throws(()=>normalizeRequestedScopes("admin:*"),/not allowed/);
  assert.throws(()=>normalizeRequestedScopes(""),/not allowed/);
});

test("resource indicators must exactly match the canonical HTTPS MCP resource",()=>{
  assert.equal(isAllowedResource("https://example.com/mcp","https://example.com/mcp"),true);
  assert.equal(isAllowedResource("https://example.com/other","https://example.com/mcp"),false);
  assert.equal(isAllowedResource("http://example.com/mcp","http://example.com/mcp"),false);
  assert.equal(isAllowedResource("https://example.com/mcp?x=1","https://example.com/mcp"),false);
});
