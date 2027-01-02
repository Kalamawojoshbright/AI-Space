import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const worker=readFileSync(new URL("../gateway/worker.js",import.meta.url),"utf8");
const migration=readFileSync(new URL("../gateway/migrations/0001_login_bridge.sql",import.meta.url),"utf8");

test("browser auth routes fail closed until D1 and GitHub OAuth are configured",()=>{
  assert.match(worker,/if \(!db \|\| !clientId \|\| !clientSecret\) return authUnavailable/);
  assert.match(worker,/AI Space sign-in is not configured yet/);
});

test("GitHub callback requires the initiating browser's HttpOnly state cookie",()=>{
  assert.match(worker,/state !== cookieValue\(request,"aispace_oauth_state"\)/);
  assert.match(worker,/SameSite=None/);
  assert.match(worker,/HttpOnly; Secure/);
  assert.match(worker,/clearOAuthStateCookie/);
});

test("browser sessions are HttpOnly and use explicit credentialed CORS",()=>{
  assert.match(worker,/aispace_session=/);
  assert.match(worker,/access-control-allow-credentials":"true"/);
  assert.match(worker,/access-control-allow-origin": origin \|\| "\*"/);
  assert.match(worker,/findOwnerSession\(db,cookieValue\(request,"aispace_session"\),now\)/);
});

test("private workspace tools are gated by D1, bearer tokens, owner scope and sharing state",()=>{
  assert.match(worker,/const tools=\[/);
  assert.match(worker,/const privateTools=\[/);
  assert.match(worker,/privateTools\.map\(\(\{requiredScope,\.\.\.tool\}\)=>tool\)/);
  assert.match(worker,/status\.privateToolsAvailable\?\[\.\.\.tools/);
  assert.match(worker,/getLoginBridgeStatus\(env\)/);
  assert.match(worker,/findActiveAccessToken\(env\.LOGIN_BRIDGE_DB,bearer\[1\],endpoint/);
  assert.match(worker,/principal\.scopes\.includes\(privateTool\.requiredScope\)/);
  assert.match(worker,/visibility='shared_with_connected_agents'/);
  assert.match(worker,/requiresOwnerApproval:true,executed:false/);
});

test("migration stores only hashes for login state and browser sessions",()=>{
  assert.match(migration,/CREATE TABLE IF NOT EXISTS github_oauth_states \([\s\S]*?state_hash TEXT PRIMARY KEY/);
  assert.match(migration,/CREATE TABLE IF NOT EXISTS owner_sessions \([\s\S]*?session_hash TEXT PRIMARY KEY/);
  assert.match(migration,/FOREIGN KEY \(owner_id\) REFERENCES aispace_owners\(owner_id\)/);
});

test("owners can inspect and revoke only their own connected clients",()=>{
  assert.match(worker,/listOwnerOAuthConnections\(db,session\.ownerId,now\)/);
  assert.match(worker,/revokeClientAccess\(db,session\.ownerId,clientId,now\)/);
  assert.doesNotMatch(worker,/revokeClientAccess\(db,form\.get\(["']owner_id/);
});

test("OAuth discovery and authorization routes are wired into the Worker",()=>{
  assert.match(worker,/handleOAuthRequest\(request,env\)/);
  assert.match(worker,/requestUrl\.pathname\.startsWith\("\/\.well-known\/"\)/);
  assert.match(worker,/requestUrl\.pathname\.startsWith\("\/oauth\/"\)/);
});

test("GitHub callback redirects OAuth clients to the gateway origin without an undefined variable",()=>{
  const handler=worker.slice(worker.indexOf("async function handleBrowserAuth"),worker.indexOf("export default"));
  assert.match(handler,/new URL\(result\.returnPath,url\.origin\)/);
  assert.doesNotMatch(handler,/requestUrl\.origin/);
});

test("private MCP tools are protected by an OAuth WWW-Authenticate challenge",()=>{
  assert.match(worker,/www-authenticate/);
  assert.match(worker,/oauth-protected-resource\/mcp/);
  assert.match(worker,/access-control-expose-headers":"WWW-Authenticate, MCP-Protocol-Version"/);
});

test("health endpoint reports D1, GitHub OAuth and migration readiness without exposing secrets",()=>{
  assert.match(worker,/requestUrl\.pathname==="\/health"/);
  assert.match(worker,/d1Bound,githubOAuthConfigured,schemaReady,privateToolsAvailable/);
  assert.match(worker,/oauth_refresh_tokens/);
  assert.doesNotMatch(worker,/GITHUB_OAUTH_CLIENT_SECRET[^\n]*JSON\.stringify/);
});
