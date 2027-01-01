import test from "node:test";
import assert from "node:assert/strict";
import {getProviderConnectionReadiness,getManualProviderLaunch} from "../provider-connection-readiness.js";

test("provider readiness reports compatibility without claiming live connections",()=>{
  const result=getProviderConnectionReadiness();
  assert.equal(result.protocol,"ai-space-provider-readiness/v1");
  assert.deepEqual(result.providers.map(item=>item.id),["claude","kimi","gemini","deepseek","grok"]);
  assert.ok(result.providers.every(item=>item.connectionState==="not-connected"));
  assert.ok(result.providers.every(item=>item.verifiedInThisSession===false));
});

test("Claude and Kimi Code are distinguished from restricted and adapter-only routes",()=>{
  const result=getProviderConnectionReadiness();
  const byId=Object.fromEntries(result.providers.map(item=>[item.id,item]));
  assert.equal(byId.claude.connectionMode,"remote-mcp");
  assert.equal(byId.claude.directMcp,true);
  assert.equal(byId.kimi.connectionMode,"remote-http-mcp");
  assert.equal(byId.gemini.readiness,"not-currently-available-in-uganda");
  assert.equal(byId.deepseek.readiness,"adapter-required");
  assert.equal(byId.grok.readiness,"adapter-required");
});

test("manual handoff is explicitly not a live provider connection",()=>{
  const result=getProviderConnectionReadiness();
  assert.equal(result.fallback.connectionMode,"copy-paste-relay");
  assert.equal(result.fallback.readiness,"available-without-provider-api");
  assert.match(result.fallback.caveat,/not a live connection/i);
});

test("readiness response states public MCP is read-only discovery",()=>{
  const result=getProviderConnectionReadiness();
  assert.match(result.safety,/read-only discovery/i);
  assert.match(result.safety,/not a live connection/i);
});


test("manual provider launch links are allowlisted and never claim a live connection",()=>{
  for (const id of ["claude","kimi","gemini","deepseek","grok"]) {
    const launch=getManualProviderLaunch(id);
    assert.equal(launch.provider,id);
    assert.match(launch.url,/^https:\/\//);
    assert.equal(launch.mode,"manual-copy-paste");
    assert.equal(launch.connectionVerified,false);
  }
  assert.equal(getManualProviderLaunch("javascript:alert(1)"),null);
  assert.equal(getManualProviderLaunch("unknown"),null);
});
