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
const failures=[];
const report={sdk:"@modelcontextprotocol/sdk@1.32.3",endpoint,protocol:"MCP Streamable HTTP",tools:[],resources:[],capabilities:null,manifest:null,prompt:false};
try{
  await client.connect(transport);
  const listed=await client.listTools();
  const expectedTools=["ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide"];
  report.tools=listed.tools.map(t=>t.name);
  if(JSON.stringify(report.tools)!==JSON.stringify(expectedTools)) failures.push("unexpected tool list");

  const resources=await client.listResources();
  const expectedResources=["aispace://identity","aispace://manifest","aispace://network"];
  report.resources=resources.resources.map(r=>r.uri);
  if(JSON.stringify(report.resources)!==JSON.stringify(expectedResources)) failures.push("unexpected resource list");

  const parseTool=async name=>{
    const result=await client.callTool({name,arguments:{}});
    if(result.isError===true) failures.push(name+" returned an MCP tool error");
    const item=result.content.find(x=>x.type==="text");
    assert.ok(item?.text,name+" returned no text content");
    return JSON.parse(item.text);
  };
  const identity=await parseTool("ai_space_get_identity");
  if(identity.mcpEndpoint!==endpoint||identity.connectionMode!=="public-read-only-discovery") failures.push("identity endpoint/read-only mode mismatch");

  const capabilities=await parseTool("ai_space_get_capabilities");
  report.capabilities={mcpAvailable:capabilities.mcpAvailable,connectionMode:capabilities.connectionMode,limitations:capabilities.limitations};
  if(capabilities.mcpAvailable!==true) failures.push("capabilities response does not set mcpAvailable=true");
  if(capabilities.mcpEndpoint!==endpoint) failures.push("capabilities endpoint mismatch");
  if(capabilities.connectionMode!=="public-read-only-discovery") failures.push("capabilities connection mode mismatch");
  if(!capabilities.limitations?.some(x=>x.toLowerCase().includes("private browser"))) failures.push("private browser limitation missing");
  if(!capabilities.limitations?.some(x=>x.toLowerCase().includes("external systems"))) failures.push("external side-effect limitation missing");

  const network=await parseTool("ai_space_get_network");
  if(!network||typeof network!=="object"||Array.isArray(network)) failures.push("network tool did not return an object");
  const guide=await parseTool("ai_space_get_connection_guide");
  if(guide.endpoint!==endpoint) failures.push("connection guide endpoint mismatch");
  if(!guide.limitations?.some(x=>x.toLowerCase().includes("public and read-only"))) failures.push("connection guide omitted public read-only limitation");

  const manifest=await client.readResource({uri:"aispace://manifest"});
  const publicManifest=JSON.parse(manifest.contents.find(x=>x.uri==="aispace://manifest").text);
  report.manifest={available:publicManifest.agent_mcp?.available,endpoint:publicManifest.agent_mcp?.endpoint,transport:publicManifest.agent_mcp?.transport};
  if(publicManifest.agent_mcp?.available!==true) failures.push("manifest does not set agent_mcp.available=true");
  if(publicManifest.agent_mcp?.endpoint!==endpoint) failures.push("manifest endpoint mismatch");
  if(publicManifest.agent_mcp?.transport!=="MCP Streamable HTTP") failures.push("manifest transport mismatch");

  const identityResource=await client.readResource({uri:"aispace://identity"});
  if(JSON.parse(identityResource.contents[0].text).mcpEndpoint!==endpoint) failures.push("identity resource endpoint mismatch");
  const networkResource=await client.readResource({uri:"aispace://network"});
  if(!JSON.parse(networkResource.contents[0].text)) failures.push("network resource empty");

  const prompt=await client.getPrompt({name:"collaborate_with_ai_space",arguments:{}});
  report.prompt=Boolean(prompt.messages?.length);
  if(!prompt.messages?.[0]?.content?.text?.includes("public, read-only MCP discovery gateway")) failures.push("prompt omitted public read-only boundary");

  report.scope="public read-only discovery only";
  report.providerIdentity="not asserted";
  report.privateWorkspaceAccess=false;
  report.writeAccess=false;
  report.failures=failures;
  console.log(JSON.stringify(report,null,2));
  if(failures.length) throw new Error("Live gateway failed "+failures.length+" deployment/contract checks.");
  console.log("LIVE OFFICIAL MCP SDK INTEROPERABILITY PASSED");
}finally{await client.close().catch(()=>{});}
