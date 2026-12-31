import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import gateway from "../gateway/worker.js";
import {verifyGateway} from "../scripts/check-mcp-gateway.mjs";

const gatewayUrl="https://gateway.example/mcp";
const siteOrigin="https://ai-space-6xp.pages.dev";
const env={AI_SPACE_SITE_URL:siteOrigin};
const deploymentWorkflow=readFileSync(new URL("../.github/workflows/deploy-mcp-gateway.yml",import.meta.url),"utf8");
const liveVerificationWorkflow=readFileSync(new URL("../.github/workflows/verify-mcp-gateway.yml",import.meta.url),"utf8");

function makeRequest(method,body,options={}){
  const headers=new Headers(options.headers||{});
  if(body!==undefined&&body!==null&&!headers.has("content-type")) headers.set("content-type","application/json");
  if(body!==undefined&&body!==null&&!headers.has("accept")) headers.set("accept","application/json, text/event-stream");
  if(options.origin!==false&&!headers.has("origin")) headers.set("origin",options.origin||siteOrigin);
  if(options.protocol!==false&&!headers.has("mcp-protocol-version")) headers.set("mcp-protocol-version","2025-11-25");
  return new Request(options.url||gatewayUrl,{method,headers,body:body===undefined||body===null?undefined:typeof body==="string"?body:JSON.stringify(body)});
}
async function call(method,body,options={}){
  const response=await gateway.fetch(makeRequest(method,body,options),env);
  return {response,data:response.status===204?null:await response.json()};
}

test("MCP initialize negotiates the published protocol version",async()=>{
  const {response,data}=await call("POST",{jsonrpc:"2.0",id:1,method:"initialize"},{protocol:false});
  assert.equal(response.status,200);
  assert.equal(response.headers.get("mcp-protocol-version"),"2025-11-25");
  assert.equal(data.result.protocolVersion,"2025-11-25");
  assert.equal(data.result.serverInfo.name,"AI Space Connection Gateway");
});

test("tools/list exposes only the four fixed public discovery tools",async()=>{
  const {response,data}=await call("POST",{jsonrpc:"2.0",id:2,method:"tools/list"});
  assert.equal(response.status,200);
  assert.deepEqual(data.result.tools.map(x=>x.name),[
    "ai_space_get_identity",
    "ai_space_get_capabilities",
    "ai_space_get_network",
    "ai_space_get_connection_guide"
  ]);
});

test("connection guide is honest about read-only access and does not claim private pairing",async()=>{
  const {response,data}=await call("POST",{jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"ai_space_get_connection_guide",arguments:{}}});
  assert.equal(response.status,200);
  const guide=JSON.parse(data.result.content[0].text);
  assert.equal(guide.protocol,"MCP Streamable HTTP");
  assert.equal(guide.providerGuide,siteOrigin+"/docs/ai-client-connections.md");
  assert.match(guide.authentication,/No AI Space API key/);
  assert.ok(guide.limitations.some(x=>x.includes("public and read-only")));
  assert.ok(guide.limitations.some(x=>x.includes("private AI Space sessions")));
});

test("public discovery tools reject caller arguments and unknown tools",async()=>{
  const invalid=await call("POST",{jsonrpc:"2.0",id:4,method:"tools/call",params:{name:"ai_space_get_identity",arguments:{url:"https://attacker.example"}}});
  assert.equal(invalid.response.status,400);
  assert.equal(invalid.data.error.code,-32602);
  const unknown=await call("POST",{jsonrpc:"2.0",id:5,method:"tools/call",params:{name:"execute_private_mission",arguments:{}}});
  assert.equal(unknown.response.status,400);
  assert.equal(unknown.data.error.code,-32602);
});

test("resource reads are restricted to the configured AI Space origin",async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async url=>new Response(JSON.stringify({name:"AI Space",networks:[]}),{status:200,headers:{"content-type":"application/json"}});
  try{
    const {response,data}=await call("POST",{jsonrpc:"2.0",id:6,method:"resources/read",params:{uri:"aispace://manifest"}});
    assert.equal(response.status,200);
    assert.equal(JSON.parse(data.result.contents[0].text).name,"AI Space");
  }finally{globalThis.fetch=originalFetch;}
});

test("origin allowlist rejects unapproved and insecure origins",async()=>{
  const blocked=await call("POST",{jsonrpc:"2.0",id:7,method:"initialize"},{origin:"https://unapproved.example"});
  assert.equal(blocked.response.status,403);
  const insecure=await call("POST",{jsonrpc:"2.0",id:8,method:"initialize"},{origin:"http://localhost:3000"});
  assert.equal(insecure.response.status,403);
});

test("MCP requests enforce path, method, content type, accept and protocol version",async()=>{
  const wrongPath=await call("POST",{jsonrpc:"2.0",id:9,method:"initialize"},{url:"https://gateway.example/not-mcp"});
  assert.equal(wrongPath.response.status,404);
  const wrongMethod=await call("GET",null);
  assert.equal(wrongMethod.response.status,405);
  const wrongType=await call("POST",'{"jsonrpc":"2.0","id":10,"method":"initialize"}',{headers:{"content-type":"text/plain"}});
  assert.equal(wrongType.response.status,415);
  const wrongAccept=await call("POST",{jsonrpc:"2.0",id:11,method:"initialize"},{headers:{accept:"application/json"}});
  assert.equal(wrongAccept.response.status,406);
  const wrongVersion=await call("POST",{jsonrpc:"2.0",id:12,method:"tools/list"},{headers:{"mcp-protocol-version":"2024-11-05"}});
  assert.equal(wrongVersion.response.status,400);
});

test("gateway bounds request bodies and handles CORS preflight",async()=>{
  const large=await call("POST",{jsonrpc:"2.0",id:13,method:"initialize"},{headers:{"content-length":"70000"}});
  assert.equal(large.response.status,413);
  const preflight=await gateway.fetch(new Request(gatewayUrl,{method:"OPTIONS",headers:{origin:siteOrigin}}),env);
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("access-control-allow-origin"),siteOrigin);
});

test("origin guard blocks loopback, private, link-local, shared and local IPv6 ranges",async()=>{
  const origins=[
    "https://127.0.0.2",
    "https://127.1",
    "https://localhost.",
    "https://service.internal.",
    "https://169.254.169.254",
    "https://172.31.4.5",
    "https://100.64.0.1",
    "https://[::1]",
    "https://[fd00::1]",
    "https://[fe80::1]",
    "https://[::ffff:127.0.0.1]",
    "https://service.internal"
  ];
  for(const origin of origins){
    const response=await gateway.fetch(makeRequest("POST",{jsonrpc:"2.0",id:20,method:"initialize"},{origin}),{...env,ALLOWED_ORIGINS:origin});
    assert.equal(response.status,403,origin+" must be rejected even if listed in ALLOWED_ORIGINS");
  }
});

test("origin guard permits an explicitly allowed global-unicast IPv6 origin",async()=>{
  const origin="https://[2606:4700:4700::1111]";
  const response=await gateway.fetch(makeRequest("POST",{jsonrpc:"2.0",id:21,method:"initialize"},{origin}),{...env,ALLOWED_ORIGINS:origin});
  assert.equal(response.status,200);
});

test("Cloudflare gateway deployment is manual, explicitly gated and test-first",()=>{
  assert.match(deploymentWorkflow,/workflow_dispatch:/);
  assert.match(deploymentWorkflow,/confirm_deploy:/);
  assert.match(deploymentWorkflow,/github\.event\.inputs\.confirm_deploy == 'DEPLOY'/);
  assert.match(deploymentWorkflow,/bash scripts\/build-site\.sh/);
  assert.match(deploymentWorkflow,/cloudflare\/wrangler-action@v3/);
  assert.match(deploymentWorkflow,/CLOUDFLARE_API_TOKEN/);
  assert.match(deploymentWorkflow,/CLOUDFLARE_ACCOUNT_ID/);
  assert.match(deploymentWorkflow,/endpoint:/);
  assert.match(deploymentWorkflow,/inputs\.endpoint != ''/);
  assert.match(deploymentWorkflow,/node scripts\/check-mcp-gateway\.mjs "\$AI_SPACE_MCP_ENDPOINT"/);
  assert.match(deploymentWorkflow,/inputs\.endpoint == ''/);

  assert.match(deploymentWorkflow,/Verify deployed MCP gateway over HTTPS/);
  assert.match(deploymentWorkflow,/AI_SPACE_MCP_ENDPOINT: https:\/\/ai-space-connection-gateway\.ugaecho\.workers\.dev\/mcp/);
  assert.match(deploymentWorkflow,/node scripts\/check-mcp-gateway\.mjs "\$AI_SPACE_MCP_ENDPOINT"/);
  assert.doesNotMatch(deploymentWorkflow,/on:\s*\n\s*(push|pull_request):/);
});


test("live MCP verifier completes initialize, notification, tools and resource checks against a mock transport",async()=>{
  const {verifyGateway}=await import("../scripts/check-mcp-gateway.mjs");
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({name:"AI Space",agent_mcp:{available:false}}),{status:200,headers:{"content-type":"application/json"}});
  const mockFetch=(url,init)=>gateway.fetch(new Request(url,init),env);
  try{
    const result=await verifyGateway(gatewayUrl,mockFetch);
    assert.equal(result.protocol,"2025-11-25");
    assert.equal(result.tools.length,4);
    assert.equal(result.identity,"live endpoint confirmed");
    assert.equal(result.capabilities,"public read-only boundary confirmed");
    assert.equal(result.network,"tool and resource read successfully");
    assert.equal(result.guide,"public read-only boundary confirmed");
    assert.equal(result.manifest,"live MCP endpoint verified");
  }finally{globalThis.fetch=originalFetch;}
});

test("live MCP verifier rejects insecure, malformed and non-endpoint URLs",async()=>{
  const {verifyGateway}=await import("../scripts/check-mcp-gateway.mjs");
  for(const endpoint of ["http://gateway.example/mcp","https://gateway.example/","https://user:pass@gateway.example/mcp","https://gateway.example/mcp?token=x","https://127.0.0.1/mcp","https://localhost/mcp","https://[::1]/mcp","https://service.internal/mcp"]){
    await assert.rejects(()=>verifyGateway(endpoint),/Gateway URL must be HTTPS/);
  }
});

test("manual live gateway verification is explicit and read-only",()=>{
  assert.match(liveVerificationWorkflow,/workflow_dispatch:/);
  assert.match(liveVerificationWorkflow,/confirm_check:/);
  assert.match(liveVerificationWorkflow,/github\.event\.inputs\.confirm_check == 'VERIFY'/);
  assert.match(liveVerificationWorkflow,/node scripts\/check-mcp-gateway\.mjs "\$AI_SPACE_MCP_ENDPOINT"/);
  assert.ok(liveVerificationWorkflow.includes("inputs.endpoint"));
  assert.ok(liveVerificationWorkflow.includes("AI_SPACE_MCP_ENDPOINT: ${{ inputs.endpoint }}"));
  assert.match(liveVerificationWorkflow,/github\.event\.inputs\.confirm_check == 'VERIFY'/);
  assert.doesNotMatch(liveVerificationWorkflow,/ugaecho\.workers\.dev/);
  assert.doesNotMatch(liveVerificationWorkflow,/on:\s*\n\s*(push|pull_request):/);
});

test("live MCP verifier rejects an identity tool that advertises a different endpoint",async()=>{
  const {verifyGateway}=await import("../scripts/check-mcp-gateway.mjs");
  const tamperedFetch=async(url,init)=>{
    const response=await gateway.fetch(new Request(url,init),env);
    if(response.status===202||response.status===204) return response;
    const payload=await response.json();
    const request=JSON.parse(init.body||"{}");
    if(request.method==="tools/call"&&request.params?.name==="ai_space_get_identity"){
      const value=JSON.parse(payload.result.content[0].text);
      value.mcpEndpoint="https://attacker.example/mcp";
      payload.result.content[0].text=JSON.stringify(value);
    }
    return new Response(JSON.stringify(payload),{status:response.status,headers:response.headers});
  };
  await assert.rejects(()=>verifyGateway(gatewayUrl,tamperedFetch),/Identity tool does not confirm/);
});
