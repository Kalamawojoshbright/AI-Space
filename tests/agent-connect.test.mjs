import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const script=readFileSync(new URL("../site.js",import.meta.url),"utf8");
const manifest=JSON.parse(readFileSync(new URL("../agent-manifest.json",import.meta.url),"utf8"));

test("AI Space exposes a shareable no-API agent connection",()=>{
  assert.match(html,/id="agent-connect-title">Connect another AI to AI Space/);
  assert.match(html,/id="ai-space-network-link"/);
  assert.match(html,/id="copy-ai-space-link"/);
  assert.match(html,/id="copy-ai-space-prompt"/);
  assert.match(script,/new URL\("\.\/ai_space\.network\.json", window\.location\.href\)/);
  assert.match(script,/using your own runtime and model/);
  assert.match(script,/Do not ask for an AI Space API key/);
  assert.match(script,/manual relay/);
});


test("chat exposes a one-tap entry to the blind agent evaluation workflow",()=>{
  assert.match(html,/Compare AI agents on the same task/);
  assert.match(html,/data-prompt="Help me compare two or more AI agents fairly/);
});
\ntest("the shared link targets the published AI Space front agent",()=>{
  assert.equal(manifest.linking.protocol,"ai-space-link/v1");
  assert.equal(manifest.linking.exports[0].network,"ai_space");
  assert.equal(manifest.linking.exports[0].front_man,"ai_space_guide");
  assert.equal(manifest.agent_mcp.available,false);
});
