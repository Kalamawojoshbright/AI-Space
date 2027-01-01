#!/usr/bin/env node
/**
 * Live end-to-end smoke test for the deployed AI Space MCP gateway.
 * Requires MCP_ENDPOINT and an installed official MCP TypeScript SDK.
 */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const endpoint=process.env.MCP_ENDPOINT;
assert.ok(endpoint,"MCP_ENDPOINT must be the exact deployed HTTPS URL ending in /mcp");
const parsed=new URL(endpoint);
assert.equal(parsed.protocol,"https:");
assert.equal(parsed.pathname,"/mcp");
assert.equal(parsed.search,"");
assert.equal(parsed.hash,"");

const prefix=process.env.MCP_SDK_PREFIX;
assert.ok(prefix,"MCP_SDK_PREFIX must point to the temporary SDK installation");
const require=createRequire(join(prefix,"package.json"));
const {Client}=await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/index.js")));
const {StreamableHTTPClientTransport}=await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")));
const transport=new StreamableHTTPClientTransport(parsed);
const client=new Client({name:"ai-space-live-interoperability-check",version:"1.0.0"});
try{
  await client.connect(transport);
  const tools=await client.listTools();
  const expectedTools=["ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide"];
  assert.deepEqual(tools.tools.map(tool=>tool.name),expectedTools);

  const resources=await client.listResources();
  const expectedResources=["aispace://identity","aispace://manifest","aispace://network"];
  assert.deepEqual(resources.resources.map(resource=>resource.uri),expectedResources);

  const readTool=async name=>{
    const result=await client.callTool({name,arguments:{}});
    assert.equal(result.isError,false,`${name} returned an MCP tool error`);
    const raw=result.content.find(item=>item.type==="text")?.text;
    assert.ok(raw,`${name} returned no text`);
    return JSON.parse(raw);
  };
  const identity=await readTool("ai_space_get_identity");
  assert.equal(identity.name,"AI Space");
  assert.equal(identity.mcpEndpoint,endpoint);
  assert.equal(identity.connectionMode,"public-read-only-discovery");

  const capabilities=await readTool("ai_space_get_capabilities");
  assert.equal(capabilities.mcpAvailable,true);
  assert.equal(capabilities.mcpEndpoint,endpoint);
  assert.equal(capabilities.connectionMode,"public-read-only-discovery");
  assert.ok(capabilities.limitations.some(item=>item.includes("private browser workspace")));
  assert.ok(capabilities.limitations.some(item=>item.includes("changes external systems")));

  const guide=await readTool("ai_space_get_connection_guide");
  assert.equal(guide.endpoint,endpoint);
  assert.ok(guide.limitations.some(item=>item.includes("public and read-only")));

  const manifestResult=await client.readResource({uri:"aispace://manifest"});
  const manifest=JSON.parse(manifestResult.contents.find(item=>item.uri==="aispace://manifest").text);
  assert.equal(manifest.agent_mcp.available,true);
  assert.equal(manifest.agent_mcp.endpoint,endpoint);
  assert.equal(manifest.agent_mcp.transport,"MCP Streamable HTTP");

  const identityResource=await client.readResource({uri:"aispace://identity"});
  assert.equal(JSON.parse(identityResource.contents[0].text).mcpEndpoint,endpoint);
  const networkResource=await client.readResource({uri:"aispace://network"});
  assert.ok(JSON.parse(networkResource.contents[0].text));

  const prompt=await client.getPrompt({name:"collaborate_with_ai_space",arguments:{}});
  assert.match(prompt.messages[0].content.text,/public, read-only MCP discovery gateway/);

  console.log("LIVE OFFICIAL MCP SDK INTEROPERABILITY PASSED");
  console.log(JSON.stringify({
    endpoint,
    sdk:"@modelcontextprotocol/sdk@1.32.3",
    protocol:"2025-11-25",
    tools:expectedTools,
    resources:expectedResources,
    prompt:"collaborate_with_ai_space",
    scope:"public read-only discovery only",
    providerIdentity:"not asserted",
    privateWorkspaceAccess:false,
    writeAccess:false
  },null,2));
}finally{
  await client.close().catch(()=>{});
}
