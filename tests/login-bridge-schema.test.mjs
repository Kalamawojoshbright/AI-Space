import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const schema=readFileSync(new URL("../gateway/migrations/0001_login_bridge.sql",import.meta.url),"utf8");

test("Login Bridge schema separates owner, OAuth client, consent, code and token records",()=>{
  for(const table of [
    "aispace_owners",
    "oauth_clients",
    "oauth_consents",
    "oauth_authorization_codes",
    "oauth_access_tokens",
    "oauth_refresh_tokens",
    "workspace_projects",
    "workspace_tasks",
    "oauth_audit_events",
    "oauth_registration_limits",
    "github_oauth_states",
    "owner_sessions"
  ]) assert.match(schema,new RegExp("CREATE TABLE IF NOT EXISTS "+table+"\\b"));
});

test("authorization codes and access tokens are stored by hash and bound to owner, client and resource",()=>{
  assert.match(schema,/code_hash TEXT PRIMARY KEY/);
  assert.match(schema,/token_hash TEXT PRIMARY KEY/);
  for(const table of ["oauth_authorization_codes","oauth_access_tokens"]){
    const start=schema.indexOf("CREATE TABLE IF NOT EXISTS "+table);
    const end=schema.indexOf(");",start);
    const definition=schema.slice(start,end);
    for(const column of ["client_id TEXT NOT NULL","owner_id TEXT NOT NULL","resource TEXT NOT NULL","expires_at INTEGER NOT NULL"])
      assert.ok(definition.includes(column),table+" missing "+column);
  }
  assert.match(schema,/code_challenge_method TEXT NOT NULL CHECK \(code_challenge_method = 'S256'\)/);
});

test("workspace data is owner-bound and task creation is not implicitly approved",()=>{
  assert.match(schema,/workspace_projects \([\s\S]*?owner_id TEXT NOT NULL[\s\S]*?FOREIGN KEY \(owner_id\) REFERENCES aispace_owners\(owner_id\)/);
  assert.match(schema,/workspace_tasks \([\s\S]*?owner_id TEXT NOT NULL[\s\S]*?FOREIGN KEY \(owner_id\) REFERENCES aispace_owners\(owner_id\)/);
  assert.match(schema,/status TEXT NOT NULL DEFAULT 'proposed'/);
});

test("schema does not store provider credentials, browser cookies or chat transcripts",()=>{
  assert.doesNotMatch(schema,/provider_api_key|api_key|browser_cookie|session_cookie|chat_transcript/i);
  assert.match(schema,/revoked_at INTEGER/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS oauth_audit_events/);
});

test("consent is explicit, client-specific and independently revocable",()=>{
  assert.match(schema,/PRIMARY KEY \(owner_id, client_id\)/);
  assert.match(schema,/revoked_at INTEGER/);
  assert.match(schema,/purpose TEXT NOT NULL/);
});

test("a task cannot link to another owner's project",()=>{
  assert.match(schema,/UNIQUE \(project_id, owner_id\)/);
  assert.match(schema,/FOREIGN KEY \(project_id, owner_id\) REFERENCES workspace_projects\(project_id, owner_id\)/);
});
