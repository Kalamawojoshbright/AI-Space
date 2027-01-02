import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const worker=readFileSync(new URL("../gateway/worker.js",import.meta.url),"utf8");

test("private workspace tools require a configured D1 store and explicit scopes",()=>{
  assert.match(worker,/const privateTools=\[/);
  assert.match(worker,/ai_space_get_my_workspace_summary[\s\S]*?requiredScope:"workspace:read"/);
  assert.match(worker,/ai_space_list_my_tasks[\s\S]*?requiredScope:"workspace:read"/);
  assert.match(worker,/ai_space_propose_task[\s\S]*?requiredScope:"tasks:propose"/);
  assert.match(worker,/tools:status\.privateToolsAvailable\?/);
});

test("private tool calls accept only an Authorization bearer token bound to the MCP resource",()=>{
  assert.match(worker,/authorization=request\.headers\.get\("authorization"\)/);
  assert.match(worker,/\^Bearer \(\[A-Za-z0-9_-\]\{43\}\)\$/);
  assert.match(worker,/findActiveAccessToken\(env\.LOGIN_BRIDGE_DB,bearer\[1\],endpoint/);
  assert.match(worker,/www-authenticate/);
  assert.match(worker,/oauth-protected-resource\/mcp/);
});

test("workspace reads are filtered to the authenticated owner's explicitly shared projects",()=>{
  assert.match(worker,/WHERE owner_id=\? AND visibility='shared_with_connected_agents'/);
  assert.match(worker,/WHERE t\.owner_id=\? AND p\.visibility='shared_with_connected_agents'/);
  assert.match(worker,/principal\.ownerId/);
  assert.doesNotMatch(worker,/args\.owner_id|params\.owner_id/);
});

test("assistant task proposals remain drafts and never trigger execution",()=>{
  assert.match(worker,/status,created_by_client_id,created_at,updated_at/);
  assert.match(worker,/VALUES \(\?,\?,\?,\?,\?,'proposed',\?,\?,\?\)/);
  assert.match(worker,/requiresOwnerApproval:true,executed:false/);
  assert.doesNotMatch(worker,/executeTask\(|runTask\(/);
});

test("OAuth challenge headers are visible to cross-origin MCP clients",()=>{
  assert.match(worker,/access-control-allow-headers":"authorization/);
  assert.match(worker,/access-control-expose-headers":"WWW-Authenticate/);
});
