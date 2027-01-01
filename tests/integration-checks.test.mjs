import assert from "node:assert/strict";
import test from "node:test";
import { runSafeIntegrationChecks } from "../integration-checks.js";

test("safe checks record successful GitHub and MCP handshakes",async()=>{
  const records=[];let tick=1000;
  const result=await runSafeIntegrationChecks({githubCheck:async()=>({connected:true,login:"demo-user"}),mcpCheck:async()=>({connected:true,origin:"https://mcp.example.org",toolCount:3}),record:item=>records.push(item),now:()=>tick+=10});
  assert.deepEqual(result.checks.map(item=>item.status),["success","success"]);
  assert.match(result.checks[0].detail,/demo-user/);assert.match(result.checks[1].detail,/3 tool/);
  assert.equal(records.length,2);assert.ok(records.every(item=>item.category==="integration"));assert.match(result.policy,/read-only/);
});

test("unconfigured connections are reported as blocked",async()=>{
  const records=[];const result=await runSafeIntegrationChecks({githubCheck:async()=>({connected:false}),mcpCheck:async()=>({connected:false}),record:item=>records.push(item)});
  assert.deepEqual(result.checks.map(item=>item.status),["blocked","blocked"]);assert.ok(records.every(item=>item.status==="blocked"));
});

test("failed checks are sanitized and recorded as errors",async()=>{
  const records=[];const result=await runSafeIntegrationChecks({githubCheck:async()=>{throw new Error("GitHub request timed out after 8000 ms.");},mcpCheck:async()=>{throw new Error("bad github_pat_abcdefghijklmnopqrstuvwxyz0123456789");},record:item=>records.push(item)});
  assert.deepEqual(result.checks.map(item=>item.status),["error","error"]);assert.match(result.checks[0].detail,/timed out/);
  assert.equal(result.checks[1].detail.includes("github_pat_"),false);assert.ok(records.every(item=>item.status==="error"));
});
