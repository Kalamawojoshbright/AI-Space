import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { issueAgentChallenge, verifyAgentProof } from "../agent-identity.js";
import { missionReceiptSigningText, verifySignedMissionReceipt, listSignedMissionReceipts, createMissionReceiptDraft } from "../mission-receipts.js";
import { createMission, addMissionStep, createMissionRun, listMissionRuns, getMissionControlSummary } from "../memory-store.js";

function fakeStorage() {
  const values = new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))};
}
async function registerProof(storage, now) {
  const challenge = issueAgentChallenge("claude-session-1",{storage,now,cryptoImpl:webcrypto});
  const pair = await webcrypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const publicKeyJwk = await webcrypto.subtle.exportKey("jwk",pair.publicKey);
  const proofSignature = await webcrypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},pair.privateKey,new TextEncoder().encode(challenge.message));
  const proof = await verifyAgentProof({challengeId:challenge.challengeId,publicKeyJwk,signature:Buffer.from(proofSignature).toString("base64url"),storage,now:now+1,cryptoImpl:webcrypto});
  return {pair,proof};
}
function makeReceipt(proof, now) {
  return {version:1,protocol:"ai-space-mission-receipt/v1",receiptId:"receipt-2026-001",agentId:"claude-session-1",fingerprint:proof.fingerprint,missionId:"mission-001",taskId:"task-01",status:"completed",summary:"Prepared a source-linked analysis draft.",evidenceRefs:["https://example.org/report"],issuedAt:now,expiresAt:now+300000,nonce:"abcdefghijklmnopqrstuvwx1234567890"};
}
async function sign(pair, receipt) {
  const bytes = await webcrypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},pair.privateKey,new TextEncoder().encode(missionReceiptSigningText(receipt)));
  return Buffer.from(bytes).toString("base64url");
}

test("verifies an agent-signed receipt only against a previously verified local key", async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const {pair,proof}=await registerProof(storage,now);
  const receipt=makeReceipt(proof,now+100);
  const signature=await sign(pair,receipt);
  const result=await verifySignedMissionReceipt({receipt,signature,storage,now:now+200,cryptoImpl:webcrypto});
  assert.equal(result.signatureStatus,"valid");
  assert.equal(result.claimStatus,"agent-signed-claim-unverified");
  assert.match(result.trustBoundary,/not independently confirmed/);
  assert.equal(listSignedMissionReceipts({storage}).receipts[0].signatureStatus,"valid");
  assert.equal(listSignedMissionReceipts({storage}).receipts[0].receipt.summary,receipt.summary);
  assert.equal(listSignedMissionReceipts({storage}).receipts[0].signature,signature);
});

test("rejects replayed receipt IDs and nonces", async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const {pair,proof}=await registerProof(storage,now);
  const receipt=makeReceipt(proof,now+100),signature=await sign(pair,receipt);
  await verifySignedMissionReceipt({receipt,signature,storage,now:now+200,cryptoImpl:webcrypto});
  await assert.rejects(verifySignedMissionReceipt({receipt,signature,storage,now:now+300,cryptoImpl:webcrypto}),/replay/);
});

test("rejects tampering, expired receipts, and unregistered agent keys", async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const {pair,proof}=await registerProof(storage,now);
  const receipt=makeReceipt(proof,now+100),signature=await sign(pair,receipt);
  const tampered={...receipt,summary:"Changed after signing"};
  await assert.rejects(verifySignedMissionReceipt({receipt:tampered,signature,storage,now:now+200,cryptoImpl:webcrypto}),/signature is invalid/);
  const expired={...receipt,receiptId:"receipt-2026-002",nonce:"zyxwvutsrqponmlkjihgfedcba0987654321"};
  await assert.rejects(verifySignedMissionReceipt({receipt:expired,signature,storage,now:expired.expiresAt,cryptoImpl:webcrypto}),/expired/);
  const unknown={...receipt,receiptId:"receipt-2026-003",nonce:"123456789012345678901234567890123456",fingerprint:"A".repeat(43)};
  await assert.rejects(verifySignedMissionReceipt({receipt:unknown,signature,storage,now:now+200,cryptoImpl:webcrypto}),/No matching/);
});

test("rejects unsafe evidence references and oversized/unknown fields", async()=>{
  const storage=fakeStorage(),now=1_800_000_000_000;
  const {proof}=await registerProof(storage,now);
  const bad=makeReceipt(proof,now+100);
  bad.evidenceRefs=["javascript:alert(1)"];
  await assert.rejects(verifySignedMissionReceipt({receipt:bad,signature:"A".repeat(86),storage,now:now+200,cryptoImpl:webcrypto}),/Evidence references/);
  const extra={...makeReceipt(proof,now+100),approved:true};
  await assert.rejects(verifySignedMissionReceipt({receipt:extra,signature:"A".repeat(86),storage,now:now+200,cryptoImpl:webcrypto}),/unknown fields/);
});


test("site action registry exposes receipt verification and read-only receipt listing", async()=>{
  const { registerActions } = await import("../site-actions.js");
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  const verify=actions.find(action=>action.name==="verify_signed_mission_receipt");
  const list=actions.find(action=>action.name==="list_signed_mission_receipts");
  const draft=actions.find(action=>action.name==="create_mission_receipt_draft");
  assert.ok(verify);
  assert.equal(verify.effect,"write");
  assert.ok(verify.inputSchema.required.includes("receipt"));
  assert.ok(list);
  assert.equal(list.effect,"read");
  assert.ok(draft);
  assert.equal(draft.effect,"read");
});


test("verified receipt is linked into the matching mission run without marking work complete", async()=>{
  const original = globalThis.localStorage;
  const had = Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const storage=fakeStorage(),now=Date.now();
  Object.defineProperty(globalThis,"localStorage",{value:storage,writable:true,configurable:true});
  try {
    const {pair,proof}=await registerProof(storage,now);
    assert.equal(createMission("Connect signed evidence to history"),true);
    const {readMemory}=await import("../memory-store.js");
    const mission=readMemory().missions[0];
    assert.equal(addMissionStep(mission.id,"Ask the agent for a signed result"),true);
    const step=readMemory().missions[0].steps[0];
    assert.equal(createMissionRun(mission.id,[step.title]),true);
    const run=listMissionRuns(mission.id)[0];
    const receipt=makeReceipt(proof,now+100);
    receipt.receiptId="receipt-history-001";
    receipt.missionId=mission.id;
    receipt.taskId=run.steps[0].id;
    const signature=await sign(pair,receipt);
    const {registerActions}=await import("../site-actions.js");
    const actions=[];
    registerActions({register:action=>actions.push(action)});
    const verify=actions.find(action=>action.name==="verify_signed_mission_receipt");
    const result=await verify.execute({receipt,signature});
    assert.equal(result.signatureStatus,"valid");
    assert.equal(result.missionHistoryLink.linked,true);
    const updated=listMissionRuns(mission.id)[0];
    assert.equal(updated.steps[0].signedReceipts.length,1);
    assert.equal(updated.steps[0].signedReceipts[0].receiptId,receipt.receiptId);
    assert.equal(updated.steps[0].signedReceipts[0].claimStatus,"agent-signed-claim-unverified");
    assert.equal(updated.steps[0].status,"pending");
    assert.equal(updated.status,"queued");
    const overview=getMissionControlSummary().find(item=>item.id===mission.id);
    assert.equal(overview.recentRuns[0].steps[0].signedReceipts[0].receiptId,receipt.receiptId);
  } finally {
    if(had) Object.defineProperty(globalThis,"localStorage",{value:original,writable:true,configurable:true});
    else delete globalThis.localStorage;
  }
});


test("mission board visibly separates signed claims from execution evidence", async()=>{
  const fs=await import("node:fs/promises");
  const js=await fs.readFile(new URL("../site.js",import.meta.url),"utf8");
  const css=await fs.readFile(new URL("../styles.css",import.meta.url),"utf8");
  assert.match(js,/Agent-signed claim · signature valid · claim not independently verified/);
  assert.match(js,/evidenceLink\.rel = "noopener noreferrer"/);
  assert.match(css,/\.mission-run-receipt-label/);
});

 
test("external agent panel supports pasting and verifying signed mission receipts", async()=>{
  const fs=await import("node:fs/promises");
  const html=await fs.readFile(new URL("../index.html",import.meta.url),"utf8");
  const js=await fs.readFile(new URL("../site.js",import.meta.url),"utf8");
  assert.match(html,/id="agent-receipt-request"/);
  assert.match(html,/id="agent-receipt-copy-request"/);
  assert.match(html,/id="agent-receipt-response"/);
  assert.match(html,/id="agent-receipt-verify"/);
  assert.match(js,/verifySignedMissionReceipt\(\{receipt:payload\.receipt,signature:payload\.signature\}\)/);
  assert.match(js,/linkVerifiedReceiptToMissionRun\(result\)/);
});


test("mission history refuses a receipt-shaped object absent from the verified receipt ledger", async()=>{
  const {linkVerifiedReceiptToMissionRun}=await import("../memory-store.js");
  const fake={signatureStatus:"valid",signerStatus:"key-possession-verified",claimStatus:"agent-signed-claim-unverified",receipt:{receiptId:"forged-receipt",missionId:"mission-001",taskId:"task-01",fingerprint:"A".repeat(43)}};
  const result=linkVerifiedReceiptToMissionRun(fake);
  assert.equal(result.linked,false);
  assert.match(result.reason,/not present in the browser's verified receipt ledger/);
});


test("receipt draft requires a key-proven agent and returns exact canonical signing text", async()=>{
  const storage=fakeStorage(),now=Date.now();
  const {proof}=await registerProof(storage,now);
  const draft=createMissionReceiptDraft({agentId:"claude-session-1",missionId:"mission-001",taskId:"task-01",storage,now:now+2,cryptoImpl:webcrypto});
  assert.equal(draft.receipt.fingerprint,proof.fingerprint);
  assert.equal(draft.receipt.expiresAt-draft.receipt.issuedAt,300000);
  assert.equal(draft.signingText,missionReceiptSigningText(draft.receipt));
  assert.match(draft.signingInstructions,/Do not reveal or return the private key/);
  assert.notEqual(draft.receipt.nonce,"");
  assert.throws(()=>createMissionReceiptDraft({agentId:"unproved-agent",missionId:"mission-001",taskId:"task-01",storage,now,cryptoImpl:webcrypto}),/Verify this agent/);
});


test("agent key proof panel prepares copyable executable instructions without exposing private keys", async()=>{
  const fs=await import("node:fs/promises");
  const html=await fs.readFile(new URL("../index.html",import.meta.url),"utf8");
  const js=await fs.readFile(new URL("../site.js",import.meta.url),"utf8");
  assert.match(html,/id="agent-proof-prompt"/);
  assert.match(html,/id="agent-proof-copy-prompt"/);
  assert.match(js,/Run this Node\\.js code with top-level await/);
  assert.match(js,/do not return it or expose its JWK/);
  assert.match(js,/Keep pair\\.privateKey available in this same session/);
});
