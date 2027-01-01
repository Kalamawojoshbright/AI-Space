#!/usr/bin/env node
/**
 * Verify a deployed gateway with the official MCP TypeScript SDK client.
 * Usage: MCP_SDK_PREFIX=/tmp/mcp-sdk node scripts/check-mcp-sdk-live.mjs https://host/mcp
 */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

function validateEndpoint(value){
  let url;
  try{url=new URL(value)}catch{throw new Error("Provide a valid absolute gateway URL.")};
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.pathname!=="/mcp")
    throw new Error("Endpoint must be HTTPS, contain no credentials/query/fragment, and end exactly in /mcp.");
  return url;
}
const endpoint=validateEndpoint(process.argv[2]||"").href;
const prefix=process.env.MCP_SDK_PREFIX;
assert.ok(prefix,"MCP_SDK_PREFIX must point to the temporary SDK installation");
const require=createRequire(join(prefix,"package.json"));
const {Client}=await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/index.js")));
const {StreamableHTTPClientTransport}=await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")));
const transport=new StreamableHTTPClientTransport(new URL(endpoint));
const client=new Client({name:"ai-space-live-interop-verifier",version:"1.0.0"});
try{
  await client.connect(transport);
  const listed=await client.listTools();
  assert.deepEqual(listed.tools.map(t=>t.name),[
    "ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide"
  ]);
  const resources=await client.listResources();
  assert.deepEqual(resources.resources.map(r=>r.uri),["aispace://identity","aispace://manifest","aispace://network"]);
  const parseTool=async name=>{
    const result=await client.callTool({name,arguments:{}});
    assert.equal(result.isError,false,name+" returned an MCP tool error");
    const item=result.content.find(x=>x.type==="text");
    assert.ok(item?.text,name+" returned no text content");
    return JSON.parse(item.text);
  };
  const identity=await parseTool("ai_space_get_identity");
  assert.equal(identity.mcpEndpoint,endpoint);
  assert.equal(identity.connectionMode,"public-read-only-discovery");
  const capabilities=await parseTool("ai_space_get_capabilities");
  assert.equal(capabilities.mcpAvailable,true);
  assert.ok(capabilities.limitations.some(x=>x.includes("private browser workspace")));
  const network=await parseTool("ai_space_get_network");
  assert.ok(network&&typeof network==="object"&&!Array.isArray(network));
  const guide=await parseTool("ai_space_get_connection_guide");
  assert.equal(guide.endpoint,endpoint);
  assert.ok(guide.limitations.some(x=>x.includes("public and read-only")));
  const manifest=await client.readResource({uri:"aispace://manifest"});
  const publicManifest=JSON.parse(manifest.contents[0].text);
  assert.equal(publicManifest.agent_mcp.endpoint,endpoint);
  assert.equal(publicManifest.agent_mcp.transport,"MCP Streamable HTTP");
  const identityResource=await client.readResource({uri:"aispace://identity"});
  assert.equal(JSON.parse(identityResource.contents[0].text).mcpEndpoint,endpoint);
  const prompt=await client.getPrompt({name:"collaborate_with_ai_space",arguments:{}});
  assert.match(prompt.messages[0].content.text,/public, read-only MCP discovery gateway/);
  console.log("LIVE OFFICIAL MCP SDK INTEROPERABILITY PASSED");
  console.log(JSON.stringify({
    sdk:"@modelcontextprotocol/sdk@1.32.3",
    endpoint,
    protocol:client.getServerVersion()?.version||"server handshake succeeded",
    tools:listed.tools.map(t=>t.name),
    resources:resources.resources.map(r=>r.uri),
    checks:["initialize","tools/list","tools/call","resources/list","resources/read","prompts/get"],
    access:"public read-only"
  },null,2));
}finally{await client.close().catch(()=>{});}
