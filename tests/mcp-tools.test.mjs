import test from "node:test";
import assert from "node:assert/strict";
import {
  connectMcpServer,
  disconnectMcpServer,
  getMcpConnectionStatus,
  registerMcpActions
} from "../mcp-tools.js";

class SessionStorage {
  constructor(){this.values=new Map();}
  getItem(key){return this.values.get(key)??null;}
  setItem(key,value){this.values.set(key,String(value));}
  removeItem(key){this.values.delete(key);}
}
let oldStorage,oldFetch,hadStorage;
test.beforeEach(()=>{
  hadStorage=Object.prototype.hasOwnProperty.call(globalThis,"sessionStorage");
  oldStorage=globalThis.sessionStorage;oldFetch=globalThis.fetch;
  Object.defineProperty(globalThis,"sessionStorage",{value:new SessionStorage(),writable:true,configurable:true});
});
test.afterEach(()=>{
  globalThis.fetch=oldFetch;
  if(hadStorage)Object.defineProperty(globalThis,"sessionStorage",{value:oldStorage,writable:true,configurable:true});
  else delete globalThis.sessionStorage;
});
function actions(){const rows=[];registerMcpActions({register:item=>rows.push(item)});return Object.fromEntries(rows.map(item=>[item.name,item]));}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json"}});
function mockMcp(){
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body);calls.push({url,body,headers:init.headers});
    if(body.method==="initialize")return json({jsonrpc:"2.0",id:body.id,result:{protocolVersion:"2025-06-18"}});
    if(body.method==="notifications/initialized")return new Response("",{status:202});
    if(body.method==="tools/list")return json({jsonrpc:"2.0",id:body.id,result:{tools:[
      {name:"lookup",description:"Read a public record",inputSchema:{type:"object",properties:{id:{type:"string"}}},annotations:{readOnlyHint:true}},
      {name:"create_record",description:"Create a record",inputSchema:{type:"object",properties:{name:{type:"string"}}},annotations:{readOnlyHint:false}}
    ]}});
    if(body.method==="tools/call")return json({jsonrpc:"2.0",id:body.id,result:{content:[{type:"text",text:"MCP tool result"}]}});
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
