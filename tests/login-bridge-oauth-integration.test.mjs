import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import gateway from "../gateway/worker.js";
import {verifyAiSpaceGateway} from "../skills/agentify-website/runtime/gateway-connection.js";
import {handleOAuthRequest} from "../gateway/oauth-server.js";
import {generateOpaqueSecret,hashOpaqueSecret,sha256Base64Url} from "../gateway/oauth-security.js";
import {revokeClientAccess,storeAuthorizationCode,redeemAuthorizationCode,findActiveAccessToken} from "../gateway/oauth-store.js";

function createD1() {
  const sqlite=new DatabaseSync(":memory:");
  const schema=readFileSync(new URL("../gateway/migrations/0001_login_bridge.sql",import.meta.url),"utf8");
  sqlite.exec(schema);
  const d1={
    prepare(sql) {
      let params=[];
      const statement={
        _sql:sql,
        get _params(){return params;},
        bind(...values){params=values;return statement;},
        async first(){return sqlite.prepare(sql).get(...params)||null;},
        async all(){return {results:sqlite.prepare(sql).all(...params)};},
        async run(){
          const result=sqlite.prepare(sql).run(...params);
          return {meta:{changes:Number(result.changes),last_row_id:String(result.lastInsertRowid??"")}};
        }
      };
      return statement;
    },
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const results=statements.map(statement=>sqlite.prepare(statement._sql).run(...statement._params));
        sqlite.exec("COMMIT");
        return results.map(result=>({meta:{changes:Number(result.changes)}}));
      } catch(error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  };
  return {d1,sqlite};
}

async function mcpCall(env,toolName,args={},token="") {
  const testEnv={GITHUB_OAUTH_CLIENT_ID:"test-github-client",GITHUB_OAUTH_CLIENT_SECRET:"test-github-secret",...env};
  const headers={
    "content-type":"application/json",
    accept:"application/json, text/event-stream",
    "mcp-protocol-version":"2025-11-25"
  };
  if(token) headers.authorization="Bearer "+token;
  return gateway.fetch(new Request("https://gateway.example/mcp",{
    method:"POST",headers,
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:toolName,arguments:args}})
  }),testEnv);
}

test("GitHub owner session → OAuth consent → PKCE token → private MCP tools → revocation",async()=>{
  const {d1,sqlite}=createD1();
  try {
    const now=Math.floor(Date.now()/1000);
    const ownerId=generateOpaqueSecret();
    const sessionToken=generateOpaqueSecret();
    const sessionHash=await hashOpaqueSecret(sessionToken);
    const redirectUri="https://client.example/callback";
    const resource="https://gateway.example/mcp";
    const verifier=generateOpaqueSecret();
    const challenge=await sha256Base64Url(verifier);

    sqlite.prepare("INSERT INTO aispace_owners (owner_id,identity_issuer,identity_subject,display_name,created_at) VALUES (?,'https://github.com','123456','owner-test',?)").run(ownerId,now);
    sqlite.prepare("INSERT INTO owner_sessions (session_hash,owner_id,created_at,expires_at,revoked_at) VALUES (?,?,?, ?,NULL)").run(sessionHash,ownerId,now,now+3600);
    const registrationResponse=await gateway.fetch(new Request("https://gateway.example/oauth/register",{
      method:"POST",
      headers:{"content-type":"application/json","cf-connecting-ip":"203.0.113.42"},
      body:JSON.stringify({
        client_name:"Test MCP Client",
        redirect_uris:[redirectUri],
        grant_types:["authorization_code","refresh_token"],
        response_types:["code"],
        token_endpoint_auth_method:"none"
      })
    }),{LOGIN_BRIDGE_DB:d1,GITHUB_OAUTH_CLIENT_ID:"test-github-client",GITHUB_OAUTH_CLIENT_SECRET:"test-github-secret"});
    assert.equal(registrationResponse.status,201);
    const registration=await registrationResponse.json();
    const clientId=registration.client_id;
    assert.match(clientId,/^[A-Za-z0-9_-]{43}$/);
    const healthResponse=await gateway.fetch(new Request("https://gateway.example/health"),{
      LOGIN_BRIDGE_DB:d1,GITHUB_OAUTH_CLIENT_ID:"test-github-client",GITHUB_OAUTH_CLIENT_SECRET:"test-github-secret"
    });
    assert.equal(healthResponse.status,200);
    assert.equal((await healthResponse.json()).loginBridge.privateToolsAvailable,true);
    const unconfiguredHealth=await gateway.fetch(new Request("https://gateway.example/health"),{LOGIN_BRIDGE_DB:d1});
    assert.equal((await unconfiguredHealth.json()).loginBridge.privateToolsAvailable,false);
    const readyToolsResponse=await gateway.fetch(new Request("https://gateway.example/mcp",{
      method:"POST",
      headers:{"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":"2025-11-25"},
      body:JSON.stringify({jsonrpc:"2.0",id:9,method:"tools/list",params:{}})
    }),{LOGIN_BRIDGE_DB:d1,GITHUB_OAUTH_CLIENT_ID:"test-github-client",GITHUB_OAUTH_CLIENT_SECRET:"test-github-secret"});
    const readyTools=(await readyToolsResponse.json()).result.tools;
    assert.deepEqual(readyTools.map(tool=>tool.name),[
      "ai_space_get_identity","ai_space_get_capabilities","ai_space_get_network","ai_space_get_connection_guide",
      "ai_space_get_my_workspace_summary","ai_space_list_my_tasks","ai_space_propose_task"
    ]);
    assert.equal(readyTools.some(tool=>Object.hasOwn(tool,"requiredScope")),false);
    const notReadyToolsResponse=await gateway.fetch(new Request("https://gateway.example/mcp",{
      method:"POST",
      headers:{"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":"2025-11-25"},
      body:JSON.stringify({jsonrpc:"2.0",id:10,method:"tools/list",params:{}})
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal((await notReadyToolsResponse.json()).result.tools.length,4);

    const originalFetch=globalThis.fetch;
    const readyEnv={LOGIN_BRIDGE_DB:d1,GITHUB_OAUTH_CLIENT_ID:"test-github-client",GITHUB_OAUTH_CLIENT_SECRET:"test-github-secret",AI_SPACE_SITE_URL:"https://site.example"};
    globalThis.fetch=async(input,init)=>{
      const target=new URL(input instanceof Request?input.url:String(input));
      if(target.origin==="https://gateway.example") return gateway.fetch(new Request(target,init),readyEnv);
      if(target.origin==="https://site.example" && target.pathname==="/agent-manifest.json") {
        return Response.json({networks:[{description:"AI Space test network"}],actions:{agentTools:["ai_space_get_identity"]}});
      }
      if(target.origin==="https://site.example" && target.pathname==="/ai_space.network.json") return Response.json({name:"AI Space network",agents:[]});
      throw new Error("Unexpected test fetch: "+target.href);
    };
    try {
      const verification=await verifyAiSpaceGateway("https://gateway.example/mcp");
      assert.equal(verification.toolCount,7);
      assert.equal(verification.privateWorkspaceToolsAvailable,true);
      assert.equal(verification.publicDiscoveryReadOnly,true);
      assert.equal(verification.readOnly,false);
      assert.equal(verification.connectionMode,"public-discovery-plus-owner-authorized-workspace");
    } finally {
      globalThis.fetch=originalFetch;
    }
    const sharedProject=generateOpaqueSecret(),privateProject=generateOpaqueSecret();
    sqlite.prepare("INSERT INTO workspace_projects (project_id,owner_id,title,summary,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?)").run(sharedProject,ownerId,"Shared project","Visible to approved agents","shared_with_connected_agents",now,now);
    sqlite.prepare("INSERT INTO workspace_projects (project_id,owner_id,title,summary,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?)").run(privateProject,ownerId,"Private project","Never shown to agents","private",now,now);
    const sharedTaskId=generateOpaqueSecret(),privateTaskId=generateOpaqueSecret();
    sqlite.prepare("INSERT INTO workspace_tasks (task_id,owner_id,project_id,title,description,status,created_at,updated_at) VALUES (?,?,?,?,?,'proposed',?,?)").run(sharedTaskId,ownerId,sharedProject,"Shared task","Visible task",now,now);
    sqlite.prepare("INSERT INTO workspace_tasks (task_id,owner_id,project_id,title,description,status,created_at,updated_at) VALUES (?,?,?,?,?,'proposed',?,?)").run(privateTaskId,ownerId,privateProject,"Private task","Hidden task",now,now);

    const authorizeUrl=new URL("https://gateway.example/oauth/authorize");
    for(const [key,value] of Object.entries({
      client_id:clientId,
      redirect_uri:redirectUri,
      response_type:"code",
      state:"client-state-123",
      code_challenge:challenge,
      code_challenge_method:"S256",
      resource,
      scope:"workspace:read tasks:propose offline_access"
    })) authorizeUrl.searchParams.set(key,value);

    const consentPage=await handleOAuthRequest(new Request(authorizeUrl,{headers:{cookie:"aispace_session="+sessionToken}}),{LOGIN_BRIDGE_DB:d1});
    assert.equal(consentPage.status,200);
    const html=await consentPage.text();
    assert.match(html,/Test MCP Client/);
    assert.match(html,/Approve access/);
    const nonce=html.match(/name="decision_nonce" value="([^"]+)"/)?.[1];
    assert.ok(nonce);
    const consentCookie=consentPage.headers.get("set-cookie").split(";")[0];

    const decision=new URLSearchParams({
      client_id:clientId,
      redirect_uri:redirectUri,
      response_type:"code",
      state:"client-state-123",
      code_challenge:challenge,
      code_challenge_method:"S256",
      resource,
      scope:"workspace:read tasks:propose offline_access",
      decision_nonce:nonce,
      decision:"approve"
    });
    const approved=await handleOAuthRequest(new Request("https://gateway.example/oauth/authorize/decision",{
      method:"POST",
      headers:{
        "content-type":"application/x-www-form-urlencoded",
        cookie:"aispace_session="+sessionToken+"; "+consentCookie
      },
      body:decision.toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(approved.status,302);
    const callback=new URL(approved.headers.get("location"));
    assert.equal(callback.origin,new URL(redirectUri).origin);
    assert.equal(callback.searchParams.get("state"),"client-state-123");
    assert.equal(callback.searchParams.get("iss"),"https://gateway.example");
    const authorizationCode=callback.searchParams.get("code");
    assert.ok(authorizationCode);

    const malformedCode=await handleOAuthRequest(new Request("https://gateway.example/oauth/token",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({grant_type:"authorization_code",client_id:clientId,code:"x",redirect_uri:redirectUri,code_verifier:verifier,resource}).toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(malformedCode.status,400);
    assert.equal((await malformedCode.json()).error,"invalid_grant");

    const tokenForm=new URLSearchParams({
      grant_type:"authorization_code",
      client_id:clientId,
      code:authorizationCode,
      redirect_uri:redirectUri,
      code_verifier:verifier,
      resource
    });
    const tokenResponse=await handleOAuthRequest(new Request("https://gateway.example/oauth/token",{
      method:"POST",
      headers:{"content-type":"application/x-www-form-urlencoded"},
      body:tokenForm.toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(tokenResponse.status,200);
    const tokenData=await tokenResponse.json();
    assert.equal(tokenData.token_type,"Bearer");
    assert.equal(tokenData.expires_in,900);
    assert.deepEqual(tokenData.scope.split(" ").sort(),["offline_access","tasks:propose","workspace:read"]);
    assert.ok(tokenData.refresh_token);
    assert.ok(tokenData.access_token);

    const missingToken=await mcpCall({LOGIN_BRIDGE_DB:d1},"ai_space_get_my_workspace_summary");
    assert.equal(missingToken.status,401);
    assert.match(missingToken.headers.get("www-authenticate"),/oauth-protected-resource\/mcp/);

    const summaryResponse=await mcpCall({LOGIN_BRIDGE_DB:d1},"ai_space_get_my_workspace_summary",{},tokenData.access_token);
    assert.equal(summaryResponse.status,200);
    const summary=await summaryResponse.json();
    const workspace=JSON.parse(summary.result.content[0].text);
    assert.deepEqual(workspace.projects.map(project=>project.project_id),[sharedProject]);
    assert.equal(workspace.projects.some(project=>project.project_id===privateProject),false);
    assert.deepEqual(workspace.tasks.map(task=>task.task_id),[sharedTaskId]);
    const listTasksResponse=await mcpCall({LOGIN_BRIDGE_DB:d1},"ai_space_list_my_tasks",{},tokenData.access_token);
    const listedTasks=JSON.parse((await listTasksResponse.json()).result.content[0].text).tasks;
    assert.deepEqual(listedTasks.map(task=>task.task_id),[sharedTaskId]);
    const wrongAudience=await gateway.fetch(new Request("https://other-gateway.example/mcp",{
      method:"POST",
      headers:{"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":"2025-11-25",authorization:"Bearer "+tokenData.access_token},
      body:JSON.stringify({jsonrpc:"2.0",id:2,method:"tools/call",params:{name:"ai_space_get_my_workspace_summary",arguments:{}}})
    }),{LOGIN_BRIDGE_DB:d1,GITHUB_OAUTH_CLIENT_ID:"test-github-client",GITHUB_OAUTH_CLIENT_SECRET:"test-github-secret"});
    assert.equal(wrongAudience.status,401);
    assert.equal(await findActiveAccessToken(d1,tokenData.access_token,resource,tokenData.expires_in+now+1),null);
    const privateProjectProposal=await mcpCall({LOGIN_BRIDGE_DB:d1},"ai_space_propose_task",{title:"Wrong project",project_id:privateProject},tokenData.access_token);
    assert.equal((await privateProjectProposal.json()).result.isError,true);


    const proposalResponse=await mcpCall({LOGIN_BRIDGE_DB:d1},"ai_space_propose_task",{
      title:"Review shared project",
      description:"Prepare a plan but do not execute it."
    },tokenData.access_token);
    assert.equal(proposalResponse.status,200);
    const proposal=await proposalResponse.json();
    const task=JSON.parse(proposal.result.content[0].text);
    assert.equal(task.status,"proposed");
    assert.equal(task.requiresOwnerApproval,true);
    assert.equal(task.executed,false);
    const storedTask=sqlite.prepare("SELECT status,owner_id,created_by_client_id FROM workspace_tasks WHERE task_id=?").get(task.taskId);
    assert.equal(storedTask.status,"proposed");
    assert.equal(storedTask.owner_id,ownerId);
    assert.equal(storedTask.created_by_client_id,clientId);


    const concurrencyCode=generateOpaqueSecret();
    await storeAuthorizationCode(d1,{code:concurrencyCode,clientId,ownerId,redirectUri,codeChallenge:challenge,scopes:["workspace:read"],resource,now});
    const redeemArgs={code:concurrencyCode,clientId,redirectUri,resource,codeVerifier:verifier,now:now+1};
    const simultaneous=await Promise.all([
      redeemAuthorizationCode(d1,redeemArgs),
      redeemAuthorizationCode(d1,redeemArgs)
    ]);
    assert.equal(simultaneous.filter(Boolean).length,1,"authorization code must be redeemed exactly once under concurrency");

    const replay=await handleOAuthRequest(new Request("https://gateway.example/oauth/token",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:tokenForm.toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(replay.status,400);
    const replayBody=await replay.json();
    assert.equal(replayBody.error,"invalid_grant");


    const refreshForm=new URLSearchParams({
      grant_type:"refresh_token",
      client_id:clientId,
      refresh_token:tokenData.refresh_token,
      resource
    });
    const malformedRefresh=await handleOAuthRequest(new Request("https://gateway.example/oauth/token",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({grant_type:"refresh_token",client_id:clientId,refresh_token:"x",resource}).toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(malformedRefresh.status,400);
    assert.equal((await malformedRefresh.json()).error,"invalid_grant");

    const refreshed=await handleOAuthRequest(new Request("https://gateway.example/oauth/token",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:refreshForm.toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(refreshed.status,200);
    const refreshData=await refreshed.json();
    assert.ok(refreshData.access_token);
    assert.ok(refreshData.refresh_token);
    assert.notEqual(refreshData.refresh_token,tokenData.refresh_token);
    assert.equal(await findActiveAccessToken(d1,refreshData.access_token,resource,now+2)!==null,true);

    const reused=await handleOAuthRequest(new Request("https://gateway.example/oauth/token",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:refreshForm.toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(reused.status,400);
    assert.equal((await reused.json()).error,"invalid_grant");
    assert.equal(await findActiveAccessToken(d1,refreshData.access_token,resource,now+3),null);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM oauth_audit_events WHERE event_type='refresh_token_reuse_detected'").get().n,1);
    await revokeClientAccess(d1,ownerId,clientId,now+1);
    const revokeEndpoint=await handleOAuthRequest(new Request("https://gateway.example/oauth/revoke",{
      method:"POST",
      headers:{"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({client_id:clientId,token:tokenData.refresh_token}).toString()
    }),{LOGIN_BRIDGE_DB:d1});
    assert.equal(revokeEndpoint.status,200);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM oauth_audit_events WHERE event_type='refresh_token_revoked'").get().n,1);

    const revokedCall=await mcpCall({LOGIN_BRIDGE_DB:d1},"ai_space_get_my_workspace_summary",{},tokenData.access_token);
    assert.equal(revokedCall.status,401);
    assert.equal(JSON.parse(await revokedCall.text()).error,"invalid_token");
  } finally {
    sqlite.close();
  }
});
