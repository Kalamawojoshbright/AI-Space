import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {verifyAiSpaceGateway} from "../skills/agentify-website/runtime/gateway-connection.js";
import gateway from "../gateway/worker.js";

const json=(body,status=200)=>new Response(JSON.stringify(body),{
  status,
  headers:{"content-type":"application/json"}
});
let originalFetch;
test.beforeEach(()=>{originalFetch=globalThis.fetch;});
test.afterEach(()=>{globalThis.fetch=originalFetch;});

test("in-app gateway check verifies the public identity and read-only capabilities",async()=>{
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
      assert.equal(init.credentials,"omit");
      return gateway.fetch(new Request(url,init),{AI_SPACE_SITE_URL:site});
    }
    if(target.origin===site&&target.pathname==="/agent-manifest.json") return json(manifest);
    if(target.origin===site&&target.pathname==="/ai_space.network.json") return json(network);
    throw new Error("Unexpected network request: "+url);
  };
  const result=await verifyAiSpaceGateway(endpoint);
  assert.equal(result.endpoint,endpoint);
  assert.equal(result.protocol,"2025-11-25");
  assert.equal(result.toolCount,4);
  assert.equal(result.connectionMode,"public-read-only-discovery");
  assert.equal(result.readOnly,true);
});

test("in-app gateway check rejects insecure and local endpoints before network access",async()=>{
  let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error("Network must not be called.");};
  for(const endpoint of [
    "http://gateway.example/mcp",
    "https://localhost/mcp",
    "https://127.0.0.1/mcp",
    "https://localhost./mcp",
    "https://192.168.1.1/mcp",
    "https://gateway.example/"
  ]){
    await assert.rejects(()=>verifyAiSpaceGateway(endpoint),/must use HTTPS, a public DNS hostname and the exact \/mcp path/);
  }
  assert.equal(calls,0);
});

test("connection panel uses the editable endpoint for copy and live verification",()=>{
  const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
  const site=readFileSync(new URL("../site.js",import.meta.url),"utf8");
  assert.match(html,/id="test-ai-space-mcp"/);
  assert.match(html,/id="ai-space-mcp-link" type="url"/);
  assert.doesNotMatch(html,/id="ai-space-mcp-link"[^>]*readonly/);
  assert.match(site,/const endpoint = mcpField\?\.value\.trim\(\) \|\| aiSpaceMcpUrl/);
  assert.match(site,/verifyAiSpaceGateway\(endpoint\)/);
  assert.match(site,/sessionStorage\.setItem\("ai-space\.mcp-endpoint\.session\.v1"/);
  assert.match(site,/aiSpaceConnectionPrompt\.replaceAll\(aiSpaceMcpUrl, mcpField\?\.value\.trim\(\) \|\| aiSpaceMcpUrl\)/);
});
