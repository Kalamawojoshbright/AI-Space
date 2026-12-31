import test from "node:test";
import assert from "node:assert/strict";
import {McpClient} from "../skills/agentify-website/runtime/mcp.js";
import gateway from "../gateway/worker.js";

const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{
  status,
  headers:{"content-type":"application/json",...headers}
});

let originalFetch;
test.beforeEach(()=>{originalFetch=globalThis.fetch;});
test.afterEach(()=>{globalThis.fetch=originalFetch;});

test("MCP client uses the server-negotiated protocol version after initialize",async()=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body);
    assert.equal(init.credentials,"omit","MCP requests must not send ambient browser cookies");
    const version=init.headers["MCP-Protocol-Version"];
    calls.push({method:body.method,version});
    assert.equal(url,"https://gateway.example/mcp");
    if(body.method==="initialize"){
      assert.equal(version,undefined,"initialize must negotiate before sending the version header");
      assert.equal(body.params.protocolVersion,"2025-11-25");
      return json({jsonrpc:"2.0",id:body.id,result:{
        protocolVersion:"2025-11-25",
        capabilities:{tools:{listChanged:false}},
        serverInfo:{name:"AI Space Connection Gateway",version:"0.1.0"}
      }},200,{"mcp-protocol-version":"2025-11-25"});
    }
    if(body.method==="notifications/initialized"){
      assert.equal(version,"2025-11-25");
      return new Response(null,{status:202});
    }
    if(body.method==="tools/list"){
      assert.equal(version,"2025-11-25");
      return json({jsonrpc:"2.0",id:body.id,result:{tools:[{name:"ai_space_get_identity"}]}});
    }
    if(body.method==="tools/call"){
      assert.equal(version,"2025-11-25");
      assert.equal(body.params.name,"ai_space_get_identity");
      return json({jsonrpc:"2.0",id:body.id,result:{content:[{type:"text",text:"identity-ok"}]}});
    }
    throw new Error("Unexpected MCP method: "+body.method);
  };
  const client=new McpClient({url:"https://gateway.example/mcp"});
  const tools=await client.listTools();
  assert.deepEqual(tools,[{name:"ai_space_get_identity"}]);
  assert.equal(await client.callTool("ai_space_get_identity",{}),"identity-ok");
  assert.deepEqual(calls.map(call=>call.method),[
    "initialize","notifications/initialized","tools/list","tools/call"
  ]);
});

test("MCP client refuses an initialize response without a negotiated protocol version",async()=>{
  let calls=0;
  globalThis.fetch=async(url,init)=>{
    calls++;
    const body=JSON.parse(init.body);
    return json({jsonrpc:"2.0",id:body.id,result:{capabilities:{},serverInfo:{name:"broken"}}});
  };
  const client=new McpClient({url:"https://gateway.example/mcp"});
  await assert.rejects(()=>client.listTools(),/did not return a negotiated protocol version/);
  assert.equal(calls,1);
});

test("MCP client stops when the initialized notification fails",async()=>{
  let calls=0;
  globalThis.fetch=async(url,init)=>{
    calls++;
    const body=JSON.parse(init.body);
    if(body.method==="initialize") return json({jsonrpc:"2.0",id:body.id,result:{protocolVersion:"2025-11-25",capabilities:{},serverInfo:{name:"gateway"}}});
    return new Response("denied",{status:403});
  };
  const client=new McpClient({url:"https://gateway.example/mcp"});
  await assert.rejects(()=>client.listTools(),/HTTP 403 while sending initialized notification/);
  assert.equal(calls,2);
});

test("MCP client supports an older negotiated handshake version",async()=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body);
    calls.push({method:body.method,version:init.headers["MCP-Protocol-Version"]});
    if(body.method==="initialize") return json({jsonrpc:"2.0",id:body.id,result:{protocolVersion:"2025-06-18",capabilities:{},serverInfo:{name:"legacy"}}});
    if(body.method==="notifications/initialized") return new Response(null,{status:202});
    if(body.method==="tools/list") return json({jsonrpc:"2.0",id:body.id,result:{tools:[]}});
    throw new Error("Unexpected MCP method: "+body.method);
  };
  const client=new McpClient({url:"https://gateway.example/mcp"});
  assert.deepEqual(await client.listTools(),[]);
  assert.deepEqual(calls.map(call=>call.version),[undefined,"2025-06-18","2025-06-18"]);
});

test("MCP client disconnects when the server negotiates an unsupported protocol version",async()=>{
  let calls=0;
  globalThis.fetch=async(url,init)=>{
    calls++;
    const body=JSON.parse(init.body);
    return json({jsonrpc:"2.0",id:body.id,result:{protocolVersion:"2026-07-28",capabilities:{},serverInfo:{name:"modern-only"}}});
  };
  const client=new McpClient({url:"https://gateway.example/mcp"});
  await assert.rejects(()=>client.listTools(),/unsupported protocol version: 2026-07-28/);
  assert.equal(calls,1);
});

test("browser MCP client interoperates with the AI Space gateway worker",async()=>{
  const endpoint="https://gateway.example/mcp";
  const site="https://ai-space-6xp.pages.dev";
  const manifest={
    name:"AI Space",
    networks:[{description:"Open agentic workspace."}],
    actions:{agentTools:["ai_space_get_identity"]},
    agent_mcp:{available:false}
  };
  const network={name:"AI Space network",agents:[]};
  globalThis.fetch=async(url,init={})=>{
    const target=new URL(url);
    if(target.origin==="https://gateway.example"){
      return gateway.fetch(new Request(url,init),{AI_SPACE_SITE_URL:site});
    }
    if(target.origin===site&&target.pathname==="/agent-manifest.json"){
      return json(manifest);
    }
    if(target.origin===site&&target.pathname==="/ai_space.network.json"){
      return json(network);
    }
    throw new Error("Unexpected network request: "+url);
  };
  const client=new McpClient({url:endpoint,timeoutMs:3000});
  const tools=await client.listTools();
  assert.deepEqual(tools.map(tool=>tool.name),[
    "ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide"
  ]);
  const identity=JSON.parse(await client.callTool("ai_space_get_identity",{}));
  assert.equal(identity.name,"AI Space");
  assert.equal(identity.mcpEndpoint,endpoint);
  assert.equal(identity.connectionMode,"public-read-only-discovery");
});

test("MCP client supports the original Streamable HTTP protocol version",async()=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body);
    calls.push({method:body.method,version:init.headers["MCP-Protocol-Version"]});
    if(body.method==="initialize") return json({jsonrpc:"2.0",id:body.id,result:{protocolVersion:"2025-03-26",capabilities:{},serverInfo:{name:"streamable-http"}}});
    if(body.method==="notifications/initialized") return new Response(null,{status:202});
    if(body.method==="tools/list") return json({jsonrpc:"2.0",id:body.id,result:{tools:[]}});
    throw new Error("Unexpected MCP method: "+body.method);
  };
  const client=new McpClient({url:"https://gateway.example/mcp"});
  assert.deepEqual(await client.listTools(),[]);
  assert.deepEqual(calls.map(call=>call.version),[undefined,"2025-03-26","2025-03-26"]);
});
