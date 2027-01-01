import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { issueAgentChallenge, verifyAgentProof, listAgentIdentityProofs, createAgentChallenge } from "../agent-identity.js";

function fakeStorage() {
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))};
}
async function signedResponse(challenge) {
  const pair=await webcrypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const publicKeyJwk=await webcrypto.subtle.exportKey("jwk",pair.publicKey);
  const signature=await webcrypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},pair.privateKey,new TextEncoder().encode(challenge.message));
  return {publicKeyJwk,signature:Buffer.from(signature).toString("base64url")};
}

test("creates short-lived challenges with secure random nonces and exact signing text",()=>{
  const challenge=createAgentChallenge("claude-session-1",{now:1000,cryptoImpl:webcrypto});
  assert.equal(challenge.protocol,"ai-space-agent-proof/v1");
  assert.equal(challenge.agentId,"claude-session-1");
  assert.equal(challenge.expiresAt-challenge.issuedAt,5*60*1000);
  assert.match(challenge.nonce,/^[A-Za-z0-9_-]{43}$/);
  assert.ok(challenge.message.includes(challenge.nonce));
  assert.throws(()=>createAgentChallenge("../wrong",{cryptoImpl:webcrypto}),/Agent ID/);
});

test("verifies a valid signature, stores only public proof metadata and blocks replay",async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const challenge=issueAgentChallenge("claude-session-1",{storage,now,cryptoImpl:webcrypto});
  const signed=await signedResponse(challenge);
  const result=await verifyAgentProof({challengeId:challenge.challengeId,...signed,storage,now:now+1000,cryptoImpl:webcrypto});
  assert.equal(result.proofStatus,"key-possession-verified");
  assert.equal(result.identityStatus,"unverified");
  assert.match(result.fingerprint,/^[A-Za-z0-9_-]{43}$/);
  assert.match(result.trustBoundary,/does not prove/);
  assert.equal(listAgentIdentityProofs({storage}).proofs.length,1);
  await assert.rejects(verifyAgentProof({challengeId:challenge.challengeId,...signed,storage,now:now+2000,cryptoImpl:webcrypto}),/already been used/);
});

test("rejects tampered signatures and consumes the one-time challenge attempt",async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const challenge=issueAgentChallenge("gemini-session-1",{storage,now,cryptoImpl:webcrypto});
  const signed=await signedResponse(challenge);
  const bad=(signed.signature.startsWith("A")?"B":"A")+signed.signature.slice(1);
  await assert.rejects(verifyAgentProof({challengeId:challenge.challengeId,publicKeyJwk:signed.publicKeyJwk,signature:bad,storage,now:now+100,cryptoImpl:webcrypto}),/Signature did not match|Invalid signature/);
  await assert.rejects(verifyAgentProof({challengeId:challenge.challengeId,...signed,storage,now:now+200,cryptoImpl:webcrypto}),/already been used/);
  assert.equal(listAgentIdentityProofs({storage}).proofs.length,0);
});

test("rejects expired challenges, private JWK material and missing challenge IDs",async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const challenge=issueAgentChallenge("grok-session-1",{storage,now,cryptoImpl:webcrypto});
  const signed=await signedResponse(challenge);
  await assert.rejects(verifyAgentProof({challengeId:challenge.challengeId,...signed,storage,now:challenge.expiresAt,cryptoImpl:webcrypto}),/expired/);
  await assert.rejects(verifyAgentProof({challengeId:challenge.challengeId,publicKeyJwk:{...signed.publicKeyJwk,d:"private"},signature:signed.signature,storage,now:now+100,cryptoImpl:webcrypto}),/private key/);
  await assert.rejects(verifyAgentProof({challengeId:"unknown-challenge",...signed,storage,now:now+100,cryptoImpl:webcrypto}),/not found/);
});

test("identity proof listing makes the browser-local and non-provider trust boundary explicit",()=>{
  const result=listAgentIdentityProofs({storage:fakeStorage()});
  assert.equal(result.storage,"browser-local");
  assert.match(result.trustBoundary,/provider and human identity remain unverified/);
  assert.equal(result.proofs.length,0);
});
