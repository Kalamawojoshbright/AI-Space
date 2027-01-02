import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {startGitHubLogin,completeGitHubLogin,findOwnerSession,revokeOwnerSession} from "../gateway/github-login.js";

function fakeDb() {
  const state=new Map(), owners=new Map(), sessions=new Map();
  return {
    state,owners,sessions,
    prepare(sql) {
      return {bind(...args) {
        return {
          async run() {
            if(sql.includes("INSERT INTO github_oauth_states")) state.set(args[0],{return_path:args[1],expires_at:args[3],consumed_at:null});
            if(sql.includes("INSERT OR IGNORE INTO aispace_owners")) owners.set(args[1],owners.get(args[1])||{owner_id:args[0],display_name:args[2]});
            if(sql.includes("INSERT INTO owner_sessions")) sessions.set(args[0],{owner_id:args[1],expires_at:args[3],revoked_at:null});
            if(sql.includes("UPDATE owner_sessions SET revoked_at")) { const x=sessions.get(args[1]); if(x&&!x.revoked_at){x.revoked_at=args[0];return {meta:{changes:1}};} }
            return {meta:{changes:1}};
          },
          async first() {
            if(sql.includes("UPDATE github_oauth_states")) { const x=state.get(args[1]); if(x&&!x.consumed_at&&x.expires_at>args[2]) {x.consumed_at=args[0];return {return_path:x.return_path};} return null; }
            if(sql.includes("WHERE identity_issuer =")) { const x=owners.get(args[0]); return x?{owner_id:x.owner_id}:null; }
            if(sql.includes("FROM owner_sessions")) { const x=sessions.get(args[0]); return x&&x.expires_at>args[1]&&!x.revoked_at?{owner_id:x.owner_id,display_name:"test-user",expires_at:x.expires_at}:null; }
            return null;
          }
        };
      }};
    }
  };
}

test("login start stores only hashed state and blocks external return redirects",async()=>{
  const db=fakeDb();
  const result=await startGitHubLogin(db,{clientId:"github-client-id",callbackUrl:"https://gateway.example/auth/github/callback",returnPath:"//evil.example",now:100});
  const url=new URL(result.authorizationUrl);
  assert.equal(url.origin,"https://github.com");
  assert.equal(url.searchParams.get("client_id"),"github-client-id");
  assert.equal(url.searchParams.get("state").length,43);
  assert.equal([...db.state.keys()][0].includes(url.searchParams.get("state")),false);
  assert.equal(db.state.values().next().value.return_path,"/");
});

test("callback consumes state once, establishes owner and stores only session hash",async()=>{
  const db=fakeDb();
  const start=await startGitHubLogin(db,{clientId:"client-id",callbackUrl:"https://gateway.example/auth/github/callback",returnPath:"/workspace",now:100});
  const state=new URL(start.authorizationUrl).searchParams.get("state");
  const calls=[];
  const fetchImpl=async(url,options)=>{calls.push({url,options});return url.includes("access_token")?new Response(JSON.stringify({access_token:"github-secret"}),{status:200}):new Response(JSON.stringify({id:12345,login:"test-user"}),{status:200});};
  const result=await completeGitHubLogin(db,{state,code:"oauth-code",clientId:"client-id",clientSecret:"not-persisted",callbackUrl:"https://gateway.example/auth/github/callback",now:110,fetchImpl});
  assert.equal(result.displayName,"test-user");
  assert.equal(result.returnPath,"/workspace");
  assert.equal(db.owners.size,1);
  assert.equal([...db.sessions.keys()][0].includes(result.sessionToken),false);
  assert.equal(calls.length,2);
  await assert.rejects(()=>completeGitHubLogin(db,{state,code:"again",clientId:"client-id",clientSecret:"x",callbackUrl:"https://gateway.example/auth/github/callback",now:111,fetchImpl}),/invalid, expired or already used/);
});

test("owner session lookup and revocation use the stored token hash",async()=>{
  const db=fakeDb();
  const start=await startGitHubLogin(db,{clientId:"client-id",callbackUrl:"https://gateway.example/auth/github/callback",now:100});
  const state=new URL(start.authorizationUrl).searchParams.get("state");
  const result=await completeGitHubLogin(db,{state,code:"oauth-code",clientId:"client-id",clientSecret:"x",callbackUrl:"https://gateway.example/auth/github/callback",now:110,fetchImpl:async url=>url.includes("access_token")?new Response(JSON.stringify({access_token:"x"})):new Response(JSON.stringify({id:1,login:"owner"}))});
  assert.ok(await findOwnerSession(db,result.sessionToken,111));
  assert.equal(await revokeOwnerSession(db,result.sessionToken,112),true);
  assert.equal(await findOwnerSession(db,result.sessionToken,113),null);
});

test("GitHub login module does not persist provider token or client secret",()=>{
  const source=readFileSync(new URL("../gateway/github-login.js",import.meta.url),"utf8");
  assert.match(source,/authorization: `Bearer \$\{tokenData\.access_token\}`/);
  assert.doesNotMatch(source,/INSERT INTO[^;]*(access_token|client_secret)/i);
  assert.match(source,/consumed_at IS NULL AND expires_at > \?/);
});

test("GitHub OAuth accepts only the fixed HTTPS callback route",async()=>{
  await assert.rejects(()=>startGitHubLogin(fakeDb(),{clientId:"id",callbackUrl:"http://gateway.example/auth/github/callback",now:1}),/configuration or D1 binding/);
  await assert.rejects(()=>startGitHubLogin(fakeDb(),{clientId:"id",callbackUrl:"https://gateway.example/other",now:1}),/configuration or D1 binding/);
});
