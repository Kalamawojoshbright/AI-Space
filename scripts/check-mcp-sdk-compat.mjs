#!/usr/bin/env node
/**
 * Exercise the public gateway with the official MCP TypeScript SDK client.
 * Install @modelcontextprotocol/sdk into MCP_SDK_PREFIX before running.
 */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import gateway from "../gateway/worker.js";

const prefix=process.env.MCP_SDK_PREFIX;
assert.ok(prefix,"MCP_SDK_PREFIX must point to the temporary SDK installation");
const require=createRequire(join(prefix,"package.json"));
const {Client}=await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/index.js")));
const {StreamableHTTPClientTransport}=await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")));

const endpoint="https://gateway.example/mcp";
const site="https://ai-space-6xp.pages.dev";
const env={AI_SPACE_SITE_URL:site};
const manifest={
  name:"AI Space",
  networks:[{name:"ai_space",description:"An agentic workspace for discovering and coordinating independent agents."}],
  actions:{agentTools:[]}
};
const network={name:"ai_space",description:"Public AI Space network",agents:[]};
const originalFetch=globalThis.fetch;
globalThis.fetch=async input=>{
  const url=new URL(input instanceof Request?input.url:String(input));
  const value=url.pathname.endsWith("agent-manifest.json")?manifest:network;
  return new Response(JSON.stringify(value),{status:200,headers:{"content-type":"application/json"}});
};
const transport=new StreamableHTTPClientTransport(new URL(endpoint),{
  fetch:(input,init)=>gateway.fetch(new Request(input,init),env)
});
const client=new Client({name:"ai-space-sdk-interop-test",version:"1.0.0"});
try{
  await client.connect(transport);
  const listed=await client.listTools();
  assert.deepEqual(listed.tools.map(tool=>tool.name),[
    "ai_space_get_identity",
    "ai_space_get_capabilities",
    "ai_space_get_network",
    "ai_space_get_connection_guide"
  ]);
  const resources=await client.listResources();
  assert.deepEqual(resources.resources.map(resource=>resource.uri),[
    "aispace://identity","aispace://manifest","aispace://network"
  ]);
  const identity=await client.callTool({name:"ai_space_get_identity",arguments:{}});
  const identityData=JSON.parse(identity.content.find(item=>item.type==="text").text);
  assert.equal(identityData.mcpEndpoint,endpoint);
  assert.equal(identityData.connectionMode,"public-read-only-discovery");
  const capabilities=await client.callTool({name:"ai_space_get_capabilities",arguments:{}});
  assert.equal(JSON.parse(capabilities.content.find(item=>item.type==="text").text).mcpAvailable,true);
  const networkResult=await client.callTool({name:"ai_space_get_network",arguments:{}});
  assert.equal(JSON.parse(networkResult.content.find(item=>item.type==="text").text).name,"ai_space");
  const guide=await client.callTool({name:"ai_space_get_connection_guide",arguments:{}});
  assert.match(JSON.parse(guide.content.find(item=>item.type==="text").text).limitations.join(" "),/public and read-only/);
  const manifestRead=await client.readResource({uri:"aispace://manifest"});
  const published=JSON.parse(manifestRead.contents[0].text);
  assert.equal(published.agent_mcp.endpoint,endpoint);
  const prompt=await client.getPrompt({name:"collaborate_with_ai_space",arguments:{}});
  assert.match(prompt.messages[0].content.text,/public, read-only MCP discovery gateway/);
  console.log("OFFICIAL MCP SDK INTEROPERABILITY PASSED");
  console.log(JSON.stringify({
    sdk:"@modelcontextprotocol/sdk@1.32.3",
    protocol:"2025-11-25",
    tools:listed.tools.map(tool=>tool.name),
    resources:resources.resources.map(resource=>resource.uri),
    operations:["initialize","notifications/initialized","tools/list","tools/call","resources/list","resources/read","prompts/get"]
  },null,2));
}finally{
  await client.close().catch(()=>{});
  globalThis.fetch=originalFetch;
}
