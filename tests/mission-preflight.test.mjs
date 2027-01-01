import test from "node:test";
import assert from "node:assert/strict";
import { assessMissionExecutionPlan } from "../mission-preflight.js";

test("mission preflight allows local reads and flags external calls and writes",()=>{
  const result=assessMissionExecutionPlan({steps:[
    {title:"Read saved missions",toolName:"list_missions"},
    {title:"Inspect a public website",toolName:"inspect_agent_site"},
    {title:"Commit reviewed changes",toolName:"github_commit_files"},
    {title:"Open a reviewed pull request",toolName:"github_create_pull_request"}
  ]});
  assert.equal(result.status,"approval-required");
  assert.equal(result.executionStarted,false);
  assert.deepEqual(result.steps.map(step=>step.risk),["local-read","irreversible","irreversible","irreversible"]);
  assert.deepEqual(result.steps.map(step=>step.approval),["not-required","human-approval-required","human-approval-required","human-approval-required"]);
  assert.equal(result.summary.approvalsRequired,3);
});

test("mission preflight blocks unknown tools instead of guessing their safety",()=>{
  const result=assessMissionExecutionPlan({steps:[
    {title:"Use an unknown plugin",toolName:"mystery_execute_everything"}
  ]});
  assert.equal(result.status,"blocked-unknown-tools");
  assert.equal(result.steps[0].mayExecute,false);
  assert.equal(result.steps[0].approval,"blocked-unrecognized-tool");
  assert.equal(result.summary.blocked,1);
});

test("dynamic MCP tools are conservatively approval-gated",()=>{
  const result=assessMissionExecutionPlan({steps:[
    {title:"Call a connected MCP tool",toolName:"mcp_call_tool"}
  ]});
  assert.equal(result.status,"approval-required");
  assert.equal(result.steps[0].risk,"external-write");
  assert.equal(result.steps[0].approval,"human-approval-required");
});

test("mission preflight rejects malformed or oversized plans",()=>{
  assert.throws(()=>assessMissionExecutionPlan({steps:[]}),/between 1 and 20/);
  assert.throws(()=>assessMissionExecutionPlan({steps:[{title:"No tool"}]}),/title and proposed tool name/);
  assert.throws(()=>assessMissionExecutionPlan({steps:Array.from({length:21},(_,i)=>({title:"Step "+i,toolName:"list_missions"}))}),/between 1 and 20/);
});

test("the front agent exposes the mission preflight action",async()=>{
  const {registerActions}=await import("../site-actions.js");
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  const action=actions.find(item=>item.name==="assess_mission_execution_plan");
  assert.ok(action);
  assert.equal(action.effect,"read");
  const result=await action.execute({steps:[{title:"List missions",toolName:"list_missions"}]});
  assert.equal(result.status,"preflight-clear");
});
