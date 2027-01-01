import test from "node:test";
import assert from "node:assert/strict";
import gateway from "../gateway/worker.js";

const manifest={
  networks:[{description:"AI Space test agent."}],
  actions:{agentTools:["get_agent_directory","recommend_agents_for_task"]},
  agent_mcp:{available:false}
};
const network={name:"ai_space",agents:[{name:"ai_space_guide"}]};
const originalFetch=globalThis.fetch;

function mockAssets() {
  globalThis.fetch=async url=>{
    const path=new URL(url).pathname;
    if(path.endsWith("/agent-manifest.json")) return new Response(JSON.stringify(manifest),{status:200});
    if(path.endsWith("/ai_space.network.json")) return new Response(JSON.stringify(network),{status:200});
    return new Response("not found",{status:404});
  };
}
async function call(body,origin="https://client.example") {
  const req=new Request("https://gateway.example/mcp",{method:"POST",headers:{
    "content-type":"application/json","accept":"application/json, text/event-stream","mcp-protocol-version":"2025-11-25","origin":origin
  },body:JSON.stringify(body)});
  return gateway.fetch(req,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
}

test("MCP gateway initializes without an AI Space API key",async()=>{
  mockAssets();
  try {
    const response=await call({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"test",version:"1"}}});
    const data=await response.json();
    assert.equal(response.status,200);
    assert.equal(data.result.protocolVersion,"2025-11-25");
    assert.equal(data.result.serverInfo.name,"AI Space Connection Gateway");
  } finally {globalThis.fetch=originalFetch;}
});

test("MCP gateway lists four public read-only tools",async()=>{
  const response=await call({jsonrpc:"2.0",id:2,method:"tools/list",params:{}});
  const data=await response.json();
  assert.deepEqual(data.result.tools.map(t=>t.name),[
    "ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide"
  ]);
});

test("capabilities response states the private execution boundary",async()=>{
  mockAssets();
  try {
    const response=await call({jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"ai_space_get_capabilities",arguments:{}}});
    const data=await response.json();
    const result=JSON.parse(data.result.content[0].text);
    assert.equal(result.mcpAvailable,false);
    assert.ok(result.limitations.some(x=>x.includes("private browser workspace")));
  } finally {globalThis.fetch=originalFetch;}
});

test("gateway refuses untrusted local origins",async()=>{
  const response=await call({jsonrpc:"2.0",id:4,method:"tools/list",params:{}},"http://localhost:3000");
  assert.equal(response.status,403);
});

test("gateway rejects unknown tools and never accepts caller-supplied fetch URLs",async()=>{
  const response=await call({jsonrpc:"2.0",id:5,method:"tools/call",params:{name:"fetch_url",arguments:{url:"http://169.254.169.254/"}}});
  const data=await response.json();
  assert.equal(response.status,400);
  assert.equal(data.error.code,-32602);
});


test("MCP gateway publishes a collaboration prompt",async()=>{
  const response=await call({jsonrpc:"2.0",id:6,method:"prompts/list",params:{}});
  const data=await response.json();
  assert.equal(data.result.prompts[0].name,"collaborate_with_ai_space");
});

test("connection guide explains no-key read-only boundary",async()=>{
  const response=await call({jsonrpc:"2.0",id:7,method:"tools/call",params:{name:"ai_space_get_connection_guide",arguments:{}}});
  const data=await response.json();
  const guide=JSON.parse(data.result.content[0].text);
  assert.equal(guide.authentication,"No AI Space API key is required for this public read-only discovery gateway.");
  assert.ok(guide.limitations.some(x=>x.includes("not a live connection")));
});

test("MCP prompt refuses unknown prompt names",async()=>{
  const response=await call({jsonrpc:"2.0",id:8,method:"prompts/get",params:{name:"unknown"}});
  const data=await response.json();
  assert.equal(data.error.code,-32602);
});

test("gateway declares the prompts capability it implements",async()=>{
  const data=await (await call({jsonrpc:"2.0",id:9,method:"initialize",params:{}})).json();
  assert.deepEqual(data.result.capabilities.prompts,{listChanged:false});
});

test("advertised MCP endpoint is the Worker, not the static site",async()=>{
  const data=await (await call({jsonrpc:"2.0",id:10,method:"tools/call",params:{name:"ai_space_get_connection_guide",arguments:{}}})).json();
  assert.equal(JSON.parse(data.result.content[0].text).endpoint,"https://gateway.example/mcp");
});

test("gateway rejects origins outside its exact allowlist",async()=>{
  const response=await call({jsonrpc:"2.0",id:11,method:"tools/list",params:{}},"https://attacker.example");
  assert.equal(response.status,403);
});

test("gateway bounds streamed request bodies",async()=>{
  const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(70*1024));controller.close();}});
  const req=new Request("https://gateway.example/mcp",{method:"POST",headers:{
    origin:"https://client.example",
    "content-type":"application/json",
    accept:"application/json, text/event-stream"
  },body:stream,duplex:"half"});
  const response=await gateway.fetch(req,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  assert.equal(response.status,413);
});


test("MCP POST rejects requests without the required Accept media types",async()=>{
  const req=new Request("https://gateway.example/mcp",{method:"POST",headers:{
    "content-type":"application/json","accept":"application/json","origin":"https://client.example"
  },body:JSON.stringify({jsonrpc:"2.0",id:12,method:"ping"})});
  const response=await gateway.fetch(req,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  assert.equal(response.status,406);
});

test("MCP POST rejects non-JSON content types",async()=>{
  const req=new Request("https://gateway.example/mcp",{method:"POST",headers:{
    "content-type":"text/plain","accept":"application/json, text/event-stream","origin":"https://client.example"
  },body:JSON.stringify({jsonrpc:"2.0",id:13,method:"ping"})});
  const response=await gateway.fetch(req,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  assert.equal(response.status,415);
});


test("MCP initialize negotiates the supported protocol version",async()=>{
  const response=await call({jsonrpc:"2.0",id:14,method:"initialize",params:{protocolVersion:"2024-11-05",capabilities:{},clientInfo:{name:"older-client",version:"1"}}});
  const data=await response.json();
  assert.equal(data.result.protocolVersion,"2025-11-25");
  assert.equal(response.headers.get("mcp-protocol-version"),"2025-11-25");
});

test("MCP requests after initialization require the negotiated protocol header",async()=>{
  const req=new Request("https://gateway.example/mcp",{method:"POST",headers:{
    "content-type":"application/json","accept":"application/json, text/event-stream","origin":"https://client.example"
  },body:JSON.stringify({jsonrpc:"2.0",id:15,method:"tools/list",params:{}})});
  const response=await gateway.fetch(req,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  const data=await response.json();
  assert.equal(response.status,400);
  assert.match(data.error.message,/protocol version/);
});


test("MCP public discovery tools reject unexpected arguments",async()=>{
  const response=await call({jsonrpc:"2.0",id:16,method:"tools/call",params:{name:"ai_space_get_identity",arguments:{url:"https://attacker.example"}}});
  const data=await response.json();
  assert.equal(response.status,400);
  assert.match(data.error.message,/accepts no arguments/);
});

test("MCP tools/call requires a valid tool name",async()=>{
  const response=await call({jsonrpc:"2.0",id:17,method:"tools/call",params:{arguments:{}}});
  const data=await response.json();
  assert.equal(response.status,400);
  assert.equal(data.error.code,-32602);
});

test("MCP gateway returns JSON-RPC parse errors for malformed JSON",async()=>{
  const req=new Request("https://gateway.example/mcp",{method:"POST",headers:{
    "content-type":"application/json","accept":"application/json, text/event-stream","origin":"https://client.example"
  },body:"{broken"});
  const response=await gateway.fetch(req,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  const data=await response.json();
  assert.equal(response.status,400);
  assert.equal(data.error.code,-32700);
});

test("MCP gateway rejects invalid JSON-RPC envelopes",async()=>{
  const response=await call({jsonrpc:"1.0",id:18,method:"ping"});
  const data=await response.json();
  assert.equal(response.status,400);
  assert.equal(data.error.code,-32600);
});

test("MCP notifications return an empty accepted response",async()=>{
  const response=await call({jsonrpc:"2.0",method:"notifications/initialized"});
  assert.equal(response.status,202);
  assert.equal(await response.text(),"");
});

test("MCP gateway rejects unsupported methods with method-not-found",async()=>{
  const response=await call({jsonrpc:"2.0",id:19,method:"sampling/createMessage"});
  const data=await response.json();
  assert.equal(response.status,404);
  assert.equal(data.error.code,-32601);
});

test("MCP gateway only serves the exact /mcp endpoint and POST method",async()=>{
  const get=new Request("https://gateway.example/mcp",{method:"GET",headers:{origin:"https://client.example"}});
  const getResponse=await gateway.fetch(get,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  assert.equal(getResponse.status,405);
  const wrongPath=new Request("https://gateway.example/other",{method:"POST",headers:{
    origin:"https://client.example","content-type":"application/json","accept":"application/json, text/event-stream"
  },body:JSON.stringify({jsonrpc:"2.0",id:20,method:"ping"})});
  const pathResponse=await gateway.fetch(wrongPath,{AI_SPACE_SITE_URL:"https://site.example",ALLOWED_ORIGINS:"https://client.example"});
  assert.equal(pathResponse.status,404);
});


test("public asset fetches use a five-second abort timeout",async()=>{
  const originalFetch=globalThis.fetch;
  const originalTimeout=AbortSignal.timeout;
  let receivedSignal, timeoutMs;
  AbortSignal.timeout=ms=>{timeoutMs=ms;return new AbortController().signal;};
  globalThis.fetch=async (_url,options={})=>{
    receivedSignal=options.signal;
    return new Response(JSON.stringify(network),{status:200});
  };
  try {
    const response=await call({jsonrpc:"2.0",id:21,method:"resources/read",params:{uri:"aispace://network"}});
    assert.equal(response.status,200);
    assert.ok(receivedSignal instanceof AbortSignal);
    assert.equal(timeoutMs,5000);
  } finally {
    globalThis.fetch=originalFetch;
    AbortSignal.timeout=originalTimeout;
  }
});


test("gateway rejects link-local, shared IPv4 and private IPv6 origins",async()=>{
  for (const origin of [
    "https://169.254.1.2",
    "https://100.64.0.1",
    "https://172.20.0.5",
    "https://[::1]",
    "https://[fc00::1]",
    "https://[fe80::1]"
  ]) {
    const response=await call({jsonrpc:"2.0",id:22,method:"tools/list",params:{}},origin);
    assert.equal(response.status,403,origin);
  }
});
