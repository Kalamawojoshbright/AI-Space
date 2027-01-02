import {McpClient} from "./mcp.js";

const EXPECTED_TOOLS=[
  "ai_space_get_identity",
  "ai_space_get_capabilities",
  "ai_space_get_network",
  "ai_space_get_connection_guide"
];
const EXPECTED_PRIVATE_TOOLS=[
  "ai_space_get_my_workspace_summary",
  "ai_space_list_my_tasks",
  "ai_space_propose_task"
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
  if(JSON.stringify(names.slice(0,EXPECTED_TOOLS.length))!==JSON.stringify(EXPECTED_TOOLS)){
    throw new Error("The gateway did not publish the expected public discovery tools.");
  }
  const identity=parseToolJson(await client.callTool("ai_space_get_identity",{}),"Identity tool");
  const capabilities=parseToolJson(await client.callTool("ai_space_get_capabilities",{}),"Capabilities tool");
  const privateAvailable=capabilities.privateWorkspaceToolsAvailable===true;
  const expectedMode=privateAvailable?"public-discovery-plus-owner-authorized-workspace":"public-read-only-discovery";
  const expectedNames=privateAvailable?[...EXPECTED_TOOLS,...EXPECTED_PRIVATE_TOOLS]:EXPECTED_TOOLS;
  if(JSON.stringify(names)!==JSON.stringify(expectedNames)||
      identity.name!=="AI Space"||identity.mcpEndpoint!==endpoint||
      identity.connectionMode!==expectedMode||
      capabilities.mcpAvailable!==true||capabilities.mcpEndpoint!==endpoint||
      capabilities.connectionMode!==expectedMode||
      !capabilities.limitations?.some(item=>item.includes("private browser workspace"))||
      !capabilities.limitations?.some(item=>item.includes("changes external systems"))){
    throw new Error("The gateway did not confirm its public and owner-authorized access boundaries.");
  }
  return {endpoint,protocol:client.protocolVersion,toolCount:names.length,connectionMode:identity.connectionMode,readOnly:!privateAvailable,publicDiscoveryReadOnly:true,privateWorkspaceToolsAvailable:privateAvailable};
}
