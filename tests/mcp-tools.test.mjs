import test from "node:test";
import assert from "node:assert/strict";
import {
  connectMcpServer,
  disconnectMcpServer,
  getMcpConnectionStatus,
  registerMcpActions
} from "../mcp-tools.js";
import { createTeamRoom, assignTeamTask, readTeamRoom } from "../team-store.js";
import { validateMcpToolArguments } from "../mcp-tools.js";
import { listCapabilityEvidence } from "../capability-evidence.js";

class SessionStorage {
  constructor(){this.values=new Map();}
  getItem(key){return this.values.get(key)??null;}
  setItem(key,value){this.values.set(key,String(value));}
  removeItem(key){this.values.delete(key);}
}
let oldStorage,oldLocalStorage,oldFetch,hadStorage,hadLocalStorage;
test.beforeEach(()=>{
  hadStorage=Object.prototype.hasOwnProperty.call(globalThis,"sessionStorage");
  hadLocalStorage=Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  oldStorage=globalThis.sessionStorage;oldLocalStorage=globalThis.localStorage;oldFetch=globalThis.fetch;
  Object.defineProperty(globalThis,"sessionStorage",{value:new SessionStorage(),writable:true,configurable:true});
  Object.defineProperty(globalThis,"localStorage",{value:new SessionStorage(),writable:true,configurable:true});
});
test.afterEach(()=>{
  globalThis.fetch=oldFetch;
  if(hadStorage)Object.defineProperty(globalThis,"sessionStorage",{value:oldStorage,writable:true,configurable:true});
  else delete globalThis.sessionStorage;
  if(hadLocalStorage)Object.defineProperty(globalThis,"localStorage",{value:oldLocalStorage,writable:true,configurable:true});
  else delete globalThis.localStorage;
});
function actions(){const rows=[];registerMcpActions({register:item=>rows.push(item)});return Object.fromEntries(rows.map(item=>[item.name,item]));}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json"}});
function mockMcp({toolError=false}={}){
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body);calls.push({url,body,headers:init.headers});
    if(body.method==="initialize")return json({jsonrpc:"2.0",id:body.id,result:{protocolVersion:"2025-06-18"}});
    if(body.method==="notifications/initialized")return new Response("",{status:202});
    if(body.method==="tools/list")return json({jsonrpc:"2.0",id:body.id,result:{tools:[
      {name:"lookup",description:"Read a public record",inputSchema:{type:"object",properties:{id:{type:"string",minLength:1}},required:["id"],additionalProperties:false},annotations:{readOnlyHint:true}},
      {name:"create_record",description:"Create a record",inputSchema:{type:"object",properties:{name:{type:"string"}}},annotations:{readOnlyHint:false}}
    ]}});
    if(body.method==="tools/call")return json({jsonrpc:"2.0",id:body.id,result:{isError:toolError,content:[{type:"text",text:toolError?"permission denied":"MCP tool result"}]}});
    throw new Error("Unexpected MCP method "+body.method);
  };
  return calls;
}

test("MCP connector validates, lists tools and stores auth only in the browser session",async()=>{
  const calls=mockMcp();
  const result=await connectMcpServer("https://mcp.example.com/mcp","Authorization","Bearer secret-value");
  assert.deepEqual(result,{origin:"https://mcp.example.com",toolCount:2});
  assert.equal(calls[0].headers.Authorization,"Bearer secret-value");
  assert.equal(globalThis.sessionStorage.getItem("ai-space.mcp-connection.session.v1").includes("secret-value"),true);
  const status=getMcpConnectionStatus();
  assert.equal(status.connected,true);
  assert.equal(status.origin,"https://mcp.example.com");
  assert.equal(JSON.stringify(status).includes("secret-value"),false);
  const listed=await actions().mcp_list_tools.execute({});
  assert.equal(listed.tools.length,2);
  assert.equal(listed.tools[0].annotations.readOnlyHint,true);
  const called=await actions().mcp_call_tool.execute({tool_name:"lookup",arguments_json:'{"id":"42"}'});
  assert.equal(called,"MCP tool result");
  assert.equal(calls.some(call=>call.body.method==="tools/call"&&call.body.params.name==="lookup"),true);
  await assert.rejects(actions().mcp_call_tool.execute({tool_name:"lookup",arguments_json:"not-json"}),/not valid JSON/);
  await assert.rejects(actions().mcp_call_tool.execute({tool_name:"lookup",arguments_json:'{"__proto__":{}}'}),/unsafe or oversized/);
  assert.equal(actions().mcp_call_tool.effect,"irreversible");
  disconnectMcpServer();
  assert.deepEqual(getMcpConnectionStatus(),{connected:false});
});

test("MCP connector rejects insecure, local and non-MCP endpoints before network access",async()=>{
  let calls=0;globalThis.fetch=async()=>{calls++;return json({});};
  await assert.rejects(connectMcpServer("http://mcp.example.com/mcp"),/HTTPS/);
  await assert.rejects(connectMcpServer("https://localhost/mcp"),/Private and local/);
  await assert.rejects(connectMcpServer("https://[fd00::1]/mcp"),/Private and local/);
  await assert.rejects(connectMcpServer("https://example.com/tools"),/MCP endpoint/);
  assert.equal(calls,0);
});

test("MCP tools cannot be listed or called without a connection",async()=>{
  let calls=0;globalThis.fetch=async()=>{calls++;return json({});};
  await assert.rejects(actions().mcp_list_tools.execute({}),/No MCP server is connected/);
  await assert.rejects(actions().mcp_call_tool.execute({tool_name:"lookup",arguments_json:"{}"}),/No MCP server is connected/);
  assert.equal(calls,0);
});

test("MCP specialist dispatch validates exact task and records the result as unverified",async()=>{
  const calls=mockMcp();
  await connectMcpServer("https://mcp.example.com/mcp");
  const room=createTeamRoom("Research a safe integration");
  const task=assignTeamTask(room.id,"Research integration","Return source-backed findings","researcher");
  const actionsMap=actions();
  assert.equal(actionsMap.mcp_prepare_specialist_dispatch.effect,"read");
  assert.equal(actionsMap.mcp_dispatch_specialist_task.effect,"irreversible");
  await assert.rejects(actionsMap.mcp_prepare_specialist_dispatch.execute({
    room_id:room.id,task_id:task.id,role:"builder",tool_name:"lookup"
  }),/does not match/);
  const proposal=await actionsMap.mcp_prepare_specialist_dispatch.execute({
    room_id:room.id,task_id:task.id,role:"researcher",tool_name:"lookup"
  });
  assert.equal(proposal.protocol,"ai-space-mcp-specialist-dispatch/v1");
  assert.equal(proposal.executionMode,"visitor-approved-mcp-call");
  assert.equal(proposal.identityStatus,"unverified");
  assert.equal(calls.some(call=>call.body.method==="tools/call"),false);
  const result=await actionsMap.mcp_dispatch_specialist_task.execute({
    room_id:room.id,task_id:task.id,role:"researcher",tool_name:"lookup",arguments_json:'{"id":"task-brief"}'
  });
  assert.equal(result.status,"completed");
  assert.equal(result.claimStatus,"unverified");
  assert.equal(result.identityStatus,"unverified");
  assert.equal(result.result,"MCP tool result");
  const updated=readTeamRoom(room.id);
  assert.equal(updated.tasks[0].status,"completed");
  assert.equal(updated.artifacts.length,1);
  const capability=listCapabilityEvidence({role:"researcher",toolName:"lookup"});
  assert.equal(capability.total,1);
  assert.equal(capability.entries[0].status,"returned");
  assert.equal(capability.entries[0].verificationStatus,"unverified");
  assert.match(updated.artifacts[0].evidence,/MCP server https:\/\/mcp.example.com/);
  assert.equal(calls.some(call=>call.body.method==="tools/call"&&call.body.params.name==="lookup"),true);
  disconnectMcpServer();
});

test("MCP specialist dispatch refuses tasks whose dependencies are incomplete",async()=>{
  mockMcp();
  await connectMcpServer("https://mcp.example.com/mcp");
  const room=createTeamRoom("Dependency gate");
  const first=assignTeamTask(room.id,"First","Research","researcher");
  const second=assignTeamTask(room.id,"Second","Build","builder",[first.id]);
  await assert.rejects(actions().mcp_prepare_specialist_dispatch.execute({
    room_id:room.id,task_id:second.id,role:"builder",tool_name:"lookup"
  }),/dependenc/i);
  disconnectMcpServer();
});

test("MCP tool recommendations rank role and task matches without executing",async()=>{
  const calls=mockMcp();
  await connectMcpServer("https://mcp.example.com/mcp");
  const result=await actions().mcp_recommend_tools_for_specialist.execute({
    role:"researcher",task_title:"Research public record",task_description:"Search and lookup source material"
  });
  assert.equal(result.protocol,"ai-space-adapter-recommendations/v1");
  assert.equal(result.adapter.id,"mcp");
  assert.equal(result.confidence,"heuristic-not-benchmarked");
  assert.equal(result.recommendations[0].name,"lookup");
  assert.equal(result.recommendations[0].approvalRequired,true);
  assert.equal(calls.some(call=>call.body.method==="tools/call"),false);
  await assert.rejects(actions().mcp_recommend_tools_for_specialist.execute({role:"unknown",task_title:"Research"}),/supported specialist role/);
  disconnectMcpServer();
});

test("MCP tool isError response blocks task instead of recording false completion",async()=>{
  const calls=mockMcp({toolError:true});
  await connectMcpServer("https://mcp.example.com/mcp");
  const room=createTeamRoom("Check error handling");
  const task=assignTeamTask(room.id,"Run lookup","Read public record","researcher");
  await assert.rejects(actions().mcp_dispatch_specialist_task.execute({
    room_id:room.id,task_id:task.id,role:"researcher",tool_name:"lookup",arguments_json:'{"id":"valid"}'
  }),/reported an execution error/);
  const updated=readTeamRoom(room.id);
  assert.equal(updated.tasks[0].status,"blocked");
  assert.equal(updated.artifacts.length,0);
  const capability=listCapabilityEvidence({role:"researcher",toolName:"lookup"});
  assert.equal(capability.total,1);
  assert.equal(capability.entries[0].status,"failed");
  assert.equal(calls.some(call=>call.body.method==="tools/call"),true);
  disconnectMcpServer();
});

test("MCP argument schema validation blocks missing, mistyped and extra fields",()=>{
  const schema={type:"object",properties:{id:{type:"string",minLength:2},count:{type:"integer",minimum:1}},required:["id"],additionalProperties:false};
  assert.equal(validateMcpToolArguments({id:"ok",count:2},schema).valid,true);
  assert.match(validateMcpToolArguments({},schema).errors.join(" "),/required property/);
  assert.match(validateMcpToolArguments({id:"x"},schema).errors.join(" "),/minLength/);
  assert.match(validateMcpToolArguments({id:"ok",count:"2"},schema).errors.join(" "),/expected integer/);
  assert.match(validateMcpToolArguments({id:"ok",unexpected:true},schema).errors.join(" "),/additional property/);
});

test("MCP execution fails closed when a tool schema uses unsupported validation keywords",async()=>{
  const calls=mockMcp();
  await connectMcpServer("https://mcp.example.com/mcp");
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body);
    if(body.method==="tools/list") return json({jsonrpc:"2.0",id:body.id,result:{tools:[
      {name:"complex",description:"Complex schema",inputSchema:{type:"object",properties:{value:{anyOf:[{type:"string"},{type:"number"}]}}}}
    ]}});
    return originalFetch(url,init);
  };
  await assert.rejects(actions().mcp_call_tool.execute({tool_name:"complex",arguments_json:'{"value":"ok"}'}),/does not yet support/);
  assert.equal(calls.some(call=>call.body.method==="tools/call"),false);
  disconnectMcpServer();
});
