import {McpClient} from "./mcp.js";

const EXPECTED_TOOLS=[
  "ai_space_get_identity",
  "ai_space_get_capabilities",
  "ai_space_get_network",
  "ai_space_get_connection_guide"
];

function parseToolJson(text,name){
  try{return JSON.parse(text);}
  catch{throw new Error(name+" returned invalid JSON.");}
}

export async function verifyAiSpaceGateway(endpointValue){
  let url;
  try{url=new URL(String(endpointValue||"").trim());}
  catch{throw new Error("The AI Space MCP endpoint is not a valid URL.");}
  const host=url.hostname.replace(/^\[|\]$/g,"").replace(/\.$/,"").toLowerCase();
  const local=host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||
    host.endsWith(".internal")||host.endsWith(".test")||host.endsWith(".lan")||host.endsWith(".home")||host.includes(":")||
    /^\d+(?:\.\d+){3}$/.test(host)||!host.includes(".");
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||
      url.pathname!=="/mcp"||local){
    throw new Error("The AI Space gateway must use HTTPS, a public DNS hostname and the exact /mcp path.");
  }
  const endpoint=url.href;
  const client=new McpClient({url:endpoint,timeoutMs:8000});
  const tools=await client.listTools();
  const names=tools.map(tool=>tool.name);
  if(JSON.stringify(names)!==JSON.stringify(EXPECTED_TOOLS)){
    throw new Error("The gateway did not publish the expected fixed read-only tools.");
  }
  const identity=parseToolJson(await client.callTool("ai_space_get_identity",{}),"Identity tool");
  if(identity.name!=="AI Space"||identity.mcpEndpoint!==endpoint||
      identity.connectionMode!=="public-read-only-discovery"){
    throw new Error("The identity response does not confirm this public read-only gateway.");
  }
  const capabilities=parseToolJson(await client.callTool("ai_space_get_capabilities",{}),"Capabilities tool");
  if(capabilities.mcpAvailable!==true||capabilities.mcpEndpoint!==endpoint||
      capabilities.connectionMode!=="public-read-only-discovery"||
      !capabilities.limitations?.some(item=>item.includes("private browser workspace"))||
      !capabilities.limitations?.some(item=>item.includes("changes external systems"))){
    throw new Error("The gateway did not confirm its public read-only limits.");
  }
  return {endpoint,protocol:client.protocolVersion,toolCount:names.length,connectionMode:identity.connectionMode,readOnly:true};
}
