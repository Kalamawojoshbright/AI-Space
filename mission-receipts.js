// Signed mission receipts: verify agent-signed claims against a browser-local key-possession proof.
// A valid signature authenticates the signer key, not the truth of the claimed work or its evidence.
import { listAgentIdentityProofs } from "./agent-identity.js";

const STORAGE_KEY = "ai-space.signed-mission-receipts.v1";
const PROTOCOL = "ai-space-mission-receipt/v1";
const MAX_TTL_MS = 5 * 60 * 1000;
const MAX_RECORDS = 200;
const ID = /^[A-Za-z0-9._:-]{1,100}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

function defaultStorage() { try { return globalThis.localStorage || null; } catch { return null; } }
function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(value)) throw new Error("Signature must be a 64-byte base64url P-256 signature.");
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "==");
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
  const canonical = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  if (canonical !== value || bytes.length !== 64) throw new Error("Signature encoding is not canonical.");
  return bytes;
}
function readStore(storage) {
  try {
    const value = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
    if (value?.version !== 1 || !Array.isArray(value.receipts)) return {version:1,receipts:[]};
    return {version:1,receipts:value.receipts.slice(-MAX_RECORDS)};
  } catch { return {version:1,receipts:[]}; }
}
function writeStore(storage, data) {
  if (!storage) throw new Error("Browser-local storage is unavailable.");
  try { storage.setItem(STORAGE_KEY, JSON.stringify({version:1,receipts:data.receipts.slice(-MAX_RECORDS)})); }
  catch { throw new Error("Could not save the signed receipt in this browser."); }
}
function validateReceipt(r, now) {
  if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("Receipt must be an object.");
  const allowed = ["version","protocol","receiptId","agentId","fingerprint","missionId","taskId","status","summary","evidenceRefs","issuedAt","expiresAt","nonce"];
  if (Object.keys(r).some(key => !allowed.includes(key))) throw new Error("Receipt contains unknown fields.");
  if (r.version !== 1 || r.protocol !== PROTOCOL) throw new Error("Unsupported receipt protocol.");
  for (const key of ["receiptId","agentId","missionId","taskId"]) if (typeof r[key] !== "string" || !ID.test(r[key])) throw new Error("Invalid " + key + ".");
  if (typeof r.fingerprint !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(r.fingerprint)) throw new Error("Invalid signer fingerprint.");
  if (!["completed","blocked","failed","in_progress"].includes(r.status)) throw new Error("Invalid task status.");
  if (typeof r.summary !== "string" || !r.summary.trim() || r.summary.length > 500) throw new Error("Summary must be 1–500 characters.");
  if (!Array.isArray(r.evidenceRefs) || r.evidenceRefs.length > 10 || !r.evidenceRefs.every(url => typeof url === "string" && /^https:\/\/[^\s]{1,300}$/.test(url))) throw new Error("Evidence references must be up to ten HTTPS URLs.");
  if (!Number.isSafeInteger(r.issuedAt) || !Number.isSafeInteger(r.expiresAt) || r.expiresAt <= r.issuedAt || r.expiresAt-r.issuedAt > MAX_TTL_MS || r.issuedAt > now+30000 || r.expiresAt <= now) throw new Error("Receipt is expired or outside the five-minute validity window.");
  if (typeof r.nonce !== "string" || !TOKEN.test(r.nonce)) throw new Error("Invalid receipt nonce.");
  return r;
}
function encodeBase64Url(bytes) {
  const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join("");
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function randomToken(cryptoImpl, byteLength = 24) {
  const bytes = new Uint8Array(byteLength);
  cryptoImpl.getRandomValues(bytes);
  return encodeBase64Url(bytes);
}
export function createMissionReceiptDraft({agentId,missionId,taskId,status="in_progress",storage=defaultStorage(),now=Date.now(),cryptoImpl=globalThis.crypto}={}) {
  if (!cryptoImpl?.getRandomValues) throw new Error("Secure random generation is unavailable.");
  const proof = listAgentIdentityProofs({storage}).proofs.find(item => item.agentId === agentId && item.proofStatus === "key-possession-verified");
  if (!proof) throw new Error("Verify this agent's key possession before preparing a receipt.");
  const receipt = {
    version:1,protocol:PROTOCOL,receiptId:"receipt-"+randomToken(cryptoImpl,16),
    agentId:proof.agentId,fingerprint:proof.fingerprint,missionId,taskId,status,
    summary:"Replace with a factual summary of the work or blocker.",
    evidenceRefs:[],issuedAt:now,expiresAt:now+MAX_TTL_MS,nonce:randomToken(cryptoImpl,24)
  };
  validateReceipt(receipt,now);
  return {
    receipt,
    signingText:missionReceiptSigningText(receipt),
    signingInstructions:"Sign the exact signingText with the same P-256 private key used for Agent Key Proof. Do not reveal or return the private key. Return JSON containing only the receipt object (unchanged) and the base64url ECDSA-SHA256 signature. If you edit any receipt field, recompute signingText from the canonical 13-item array before signing. This request expires in five minutes."
  };
}

export function missionReceiptSigningText(r) {
  // Fixed positional encoding avoids object-key ordering ambiguity across runtimes.
  return JSON.stringify([PROTOCOL,r.version,r.receiptId,r.agentId,r.fingerprint,r.missionId,r.taskId,r.status,r.summary,r.evidenceRefs,r.issuedAt,r.expiresAt,r.nonce]);
}
export async function verifySignedMissionReceipt({receipt,signature,storage=defaultStorage(),now=Date.now(),cryptoImpl=globalThis.crypto}={}) {
  if (!cryptoImpl?.subtle) throw new Error("Web Crypto is unavailable; use a secure HTTPS context.");
  validateReceipt(receipt,now);
  const proof = listAgentIdentityProofs({storage}).proofs.find(item =>
    item.fingerprint === receipt.fingerprint && item.agentId === receipt.agentId && item.proofStatus === "key-possession-verified"
  );
  if (!proof) throw new Error("No matching browser-local key-possession proof exists. Verify the agent key first.");
  const store = readStore(storage);
  if (store.receipts.some(item => item.receiptId === receipt.receiptId || item.nonce === receipt.nonce)) throw new Error("Receipt replay detected.");
  const signatureBytes = decodeBase64Url(signature);
  // Reserve the one-time receipt ID before awaiting cryptographic verification to block concurrent replay attempts.
  store.receipts.push({receiptId:receipt.receiptId,nonce:receipt.nonce,agentId:receipt.agentId,fingerprint:receipt.fingerprint,verifiedAt:new Date(now).toISOString(),signatureStatus:"pending"});
  writeStore(storage,store);
  let valid = false;
  try {
    const key = await cryptoImpl.subtle.importKey("jwk",proof.publicKeyJwk,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    valid = await cryptoImpl.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,signatureBytes,new TextEncoder().encode(missionReceiptSigningText(receipt)));
  } catch (error) {
    throw new Error("Receipt signature could not be checked: " + error.message);
  }
  const updated = readStore(storage);
  const row = updated.receipts.find(item=>item.receiptId===receipt.receiptId);
  if (!valid) {
    if (row) row.signatureStatus = "invalid";
    writeStore(storage,updated);
    throw new Error("Receipt signature is invalid. This receipt ID is consumed and cannot be retried.");
  }
  if (row) {
    row.signatureStatus = "valid";
    row.receipt = {...receipt,evidenceRefs:[...receipt.evidenceRefs]};
    row.signature = signature;
  }
  writeStore(storage,updated);
  return {
    receipt:{...receipt,evidenceRefs:[...receipt.evidenceRefs]},
    signatureStatus:"valid",
    signerStatus:"key-possession-verified",
    claimStatus:"agent-signed-claim-unverified",
    trustBoundary:"The verified key signed this receipt. AI Space has not independently confirmed the task, summary, status, or evidence URLs. A signed claim is not proof that the work was done."
  };
}
export function listSignedMissionReceipts({storage=defaultStorage()}={}) {
  return {
    receipts:readStore(storage).receipts.map(item=>({...item,receipt:item.receipt?{...item.receipt,evidenceRefs:[...item.receipt.evidenceRefs]}:undefined})),
    storage:"browser-local",
    trustBoundary:"Records show signature checks only. They do not certify task completion or evidence truth."
  };
}
