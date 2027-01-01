import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
const site=await readFile(new URL("../site.js",import.meta.url),"utf8");
const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");

test("chat activity exposes the manual external agent key proof flow",()=>{
  for(const id of ["agent-proof-agent","agent-proof-issue","agent-proof-challenge","agent-proof-copy","agent-proof-response","agent-proof-verify","agent-proof-records","agent-proof-status"]) assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(html,/Never paste a private key here/);
  assert.match(site,/issueAgentChallenge\(agentId\)/);
  assert.match(site,/verifyAgentProof\(\{challengeId:currentAgentProofChallengeId/);
  assert.match(site,/renderAgentIdentityProofs\(\)/);
});

test("proof UI distinguishes key possession from provider identity",()=>{
  assert.match(html,/does not prove the key belongs to Claude, Gemini, Grok/);
  assert.match(site,/Provider\/person identity is still unverified/);
  assert.match(css,/\.agent-key-proof-panel/);
  assert.match(css,/@media\(max-width:520px\)\{\.agent-proof-controls/);
});
