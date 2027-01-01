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
const failures=[];
const report={endpoint,sdk:"@modelcontextprotocol/sdk@1.32.3",protocol:"2025-11-25",tools:[],resources:[],prompt:false,capabilities:null,manifest:null};
try{
  await client.connect(transport);
  const tools=await client.listTools();
  const expectedTools=["ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide"];
  report.tools=tools.tools.map(tool=>tool.name);
  if(JSON.stringify(report.tools)!==JSON.stringify(expectedTools)) failures.push("unexpected tool list");

  const resources=await client.listResources();
  const expectedResources=["aispace://identity","aispace://manifest","aispace://network"];
  report.resources=resources.resources.map(resource=>resource.uri);
  if(JSON.stringify(report.resources)!==JSON.stringify(expectedResources)) failures.push("unexpected resource list");

  const readTool=async name=>{
    const result=await client.callTool({name,arguments:{}});
    if(result.isError) failures.push(name+" returned an MCP tool error");
    const raw=result.content.find(item=>item.type==="text")?.text;
    assert.ok(raw,name+" returned no text");
    return JSON.parse(raw);
  };
  const identity=await readTool("ai_space_get_identity");
  if(identity.name!=="AI Space"||identity.mcpEndpoint!==endpoint||identity.connectionMode!=="public-read-only-discovery"){
    failures.push("identity response did not confirm the tested endpoint and read-only mode");
  }

  const capabilities=await readTool("ai_space_get_capabilities");
  report.capabilities={mcpAvailable:capabilities.mcpAvailable,connectionMode:capabilities.connectionMode,limitations:capabilities.limitations};
  if(capabilities.mcpAvailable!==true) failures.push("live capabilities response says mcpAvailable is not true");
  if(capabilities.mcpEndpoint!==endpoint) failures.push("capabilities endpoint does not match tested endpoint");
  if(capabilities.connectionMode!=="public-read-only-discovery") failures.push("capabilities did not identify read-only discovery mode");
  if(!capabilities.limitations?.some(item=>item.toLowerCase().includes("private browser"))) failures.push("capabilities omitted private browser limitation");
  if(!capabilities.limitations?.some(item=>item.toLowerCase().includes("external systems"))) failures.push("capabilities omitted external side-effect limitation");

  const guide=await readTool("ai_space_get_connection_guide");
  if(guide.endpoint!==endpoint) failures.push("connection guide endpoint does not match tested endpoint");
  if(!guide.limitations?.some(item=>item.toLowerCase().includes("public and read-only"))) failures.push("connection guide omitted public read-only limitation");

  const manifestResult=await client.readResource({uri:"aispace://manifest"});
  const manifest=JSON.parse(manifestResult.contents.find(item=>item.uri==="aispace://manifest").text);
  report.manifest={available:manifest.agent_mcp?.available,endpoint:manifest.agent_mcp?.endpoint,transport:manifest.agent_mcp?.transport};
  if(manifest.agent_mcp?.available!==true) failures.push("published manifest does not mark MCP as available");
  if(manifest.agent_mcp?.endpoint!==endpoint) failures.push("published manifest endpoint does not match tested endpoint");
  if(manifest.agent_mcp?.transport!=="MCP Streamable HTTP") failures.push("published manifest transport is incorrect");

  const identityResource=await client.readResource({uri:"aispace://identity"});
  if(JSON.parse(identityResource.contents[0].text).mcpEndpoint!==endpoint) failures.push("identity resource endpoint mismatch");
  const networkResource=await client.readResource({uri:"aispace://network"});
  if(!JSON.parse(networkResource.contents[0].text)) failures.push("network resource was empty");

  const prompt=await client.getPrompt({name:"collaborate_with_ai_space",arguments:{}});
  report.prompt=Boolean(prompt.messages?.length);
  if(!prompt.messages?.[0]?.content?.text?.includes("public, read-only MCP discovery gateway")){
    failures.push("collaboration prompt omitted the public read-only boundary");
  }

  report.scope="public read-only discovery only";
  report.providerIdentity="not asserted";
  report.privateWorkspaceAccess=false;
  report.writeAccess=false;
  report.failures=failures;
  console.log(JSON.stringify(report,null,2));
  if(failures.length) throw new Error("Live gateway failed " + failures.length + " deployment/contract checks.");
  console.log("LIVE OFFICIAL MCP SDK INTEROPERABILITY PASSED");
}finally{
  await client.close().catch(()=>{});
}
