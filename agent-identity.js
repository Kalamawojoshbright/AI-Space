const STORAGE_KEY = "ai-space.agent-key-proof.v1";
const MAX_PENDING = 20;
const MAX_PROOFS = 100;
const MAX_TTL_MS = 5 * 60 * 1000;
const PROTOCOL = "ai-space-agent-proof/v1";

function defaultStorage() { try { return globalThis.localStorage || null; } catch { return null; } }
function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function base64UrlToBytes(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{80,100}$/.test(value)) throw new Error("Invalid signature encoding.");
  const base64 = value.replace(/-/g,"+").replace(/_/g,"/") + "=".repeat((4-value.length%4)%4);
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  if (bytesToBase64Url(bytes) !== value) throw new Error("Invalid non-canonical signature encoding.");
  return bytes;
}
function cleanAgentId(value) {
  const id = String(value || "").trim();
  if (!/^[A-Za-z0-9._:-]{1,100}$/.test(id)) throw new Error("Agent ID must be 1–100 safe characters.");
  return id;
}
function readStore(storage) {
  try {
    const data = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
    if (data?.version !== 1 || !Array.isArray(data.pending) || !Array.isArray(data.proofs)) return {version:1,pending:[],proofs:[]};
    return {version:1,pending:data.pending.slice(-MAX_PENDING),proofs:data.proofs.slice(-MAX_PROOFS)};
  } catch { return {version:1,pending:[],proofs:[]}; }
}
function writeStore(storage, data) {
  if (!storage) throw new Error("Browser-local storage is unavailable.");
  try { storage.setItem(STORAGE_KEY,JSON.stringify({version:1,pending:data.pending.slice(-MAX_PENDING),proofs:data.proofs.slice(-MAX_PROOFS)})); }
  catch { throw new Error("Could not save the identity proof record in this browser."); }
}
function challengeMessage(challenge) {
  return [PROTOCOL,challenge.agentId,challenge.challengeId,challenge.nonce,String(challenge.issuedAt),String(challenge.expiresAt)].join("\n");
}
function validatePublicJwk(jwk) {
  if (!jwk || typeof jwk !== "object" || Array.isArray(jwk) || Object.hasOwn(jwk,"d")) throw new Error("Provide a public P-256 JWK only; private key material is not accepted.");
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(jwk.x) || !/^[A-Za-z0-9_-]{43}$/.test(jwk.y)) throw new Error("Public key must be a valid P-256 elliptic-curve JWK.");
  return {kty:"EC",crv:"P-256",x:jwk.x,y:jwk.y,ext:true,key_ops:["verify"]};
}

export function createAgentChallenge(agentId, {now=Date.now(),ttlMs=MAX_TTL_MS,cryptoImpl=globalThis.crypto}={}) {
  const id=cleanAgentId(agentId);
  if (!cryptoImpl?.getRandomValues) throw new Error("Secure browser randomness is unavailable.");
  const ttl=Math.max(1000,Math.min(MAX_TTL_MS,Number(ttlMs)||MAX_TTL_MS));
  const challengeId=bytesToBase64Url(cryptoImpl.getRandomValues(new Uint8Array(16)));
  const nonce=bytesToBase64Url(cryptoImpl.getRandomValues(new Uint8Array(32)));
  const challenge={version:1,protocol:PROTOCOL,agentId:id,challengeId,nonce,issuedAt:Number(now),expiresAt:Number(now)+ttl};
  return {...challenge,message:challengeMessage(challenge)};
}

export function issueAgentChallenge(agentId, {storage=defaultStorage(),now=Date.now(),ttlMs=MAX_TTL_MS,cryptoImpl=globalThis.crypto}={}) {
  const challenge=createAgentChallenge(agentId,{now,ttlMs,cryptoImpl});
  const store=readStore(storage);
  store.pending=store.pending.filter(item=>item?.challenge?.expiresAt>now && !item.used);
  store.pending.push({challenge,used:false});
  writeStore(storage,store);
  return {...challenge,instructions:"Ask the named agent to sign the exact message using its own P-256 private key and return the public JWK plus a base64url ECDSA-SHA256 signature. Never share a private key."};
}

export async function verifyAgentProof({challengeId,publicKeyJwk,signature,storage=defaultStorage(),now=Date.now(),cryptoImpl=globalThis.crypto}={}) {
  if (!cryptoImpl?.subtle) throw new Error("Web Crypto is unavailable; use a secure HTTPS context.");
  const store=readStore(storage);
  const record=store.pending.find(item=>item?.challenge?.challengeId===challengeId);
  if (!record) throw new Error("Challenge not found in this browser. Create a fresh challenge.");
  if (record.used) throw new Error("Challenge has already been used (replay blocked).");
  const challenge=record.challenge;
  if (challenge.protocol!==PROTOCOL || challenge.version!==1 || challenge.expiresAt<=now || challenge.issuedAt>now+30000 || challenge.expiresAt-challenge.issuedAt>MAX_TTL_MS) throw new Error("Challenge is invalid or expired. Create a fresh challenge.");
  const jwk=validatePublicJwk(publicKeyJwk);
  const signatureBytes=base64UrlToBytes(signature);
  // Consume before the first asynchronous crypto operation so a second attempt cannot race this one.
  record.used=true;
  writeStore(storage,store);
  const key=await cryptoImpl.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},true,["verify"]);
  const valid=await cryptoImpl.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,signatureBytes,new TextEncoder().encode(challengeMessage(challenge)));
  if (!valid) throw new Error("Signature did not match this challenge and public key. The one-time challenge is now consumed.");
  const fingerprintBytes=await cryptoImpl.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({kty:jwk.kty,crv:jwk.crv,x:jwk.x,y:jwk.y})));
  const fingerprint=bytesToBase64Url(new Uint8Array(fingerprintBytes));
  const updated=readStore(storage);
  const proof={agentId:challenge.agentId,fingerprint,publicKeyJwk:jwk,proofStatus:"key-possession-verified",identityStatus:"unverified",verifiedAt:new Date(now).toISOString(),challengeId};
  updated.proofs=updated.proofs.filter(item=>item.fingerprint!==fingerprint);
  updated.proofs.push(proof);
  writeStore(storage,updated);
  return {...proof,trustBoundary:"This proves possession of the private key matching the supplied public key at verification time. It does not prove that the key belongs to Claude, Gemini, Grok, a human, or any named provider."};
}

export function listAgentIdentityProofs({storage=defaultStorage()}={}) {
  const store=readStore(storage);
  return {proofs:store.proofs.map(item=>({...item,publicKeyJwk:{...item.publicKeyJwk}})),pendingChallenges:store.pending.filter(item=>!item.used).length,storage:"browser-local",trustBoundary:"Key-possession proof only; provider and human identity remain unverified."};
}
