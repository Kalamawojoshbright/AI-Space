import test from "node:test";
import assert from "node:assert/strict";
import {
  connectGitHubToken,
  disconnectGitHub,
  getGitHubConnectionStatus,
  registerGitHubActions
} from "../github-tools.js";

class SessionStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

let oldStorage, oldFetch, hadStorage;
test.beforeEach(() => {
  hadStorage = Object.prototype.hasOwnProperty.call(globalThis, "sessionStorage");
  oldStorage = globalThis.sessionStorage;
  oldFetch = globalThis.fetch;
  Object.defineProperty(globalThis, "sessionStorage", {value:new SessionStorage(), writable:true, configurable:true});
});
test.afterEach(() => {
  globalThis.fetch = oldFetch;
  if (hadStorage) Object.defineProperty(globalThis, "sessionStorage", {value:oldStorage, writable:true, configurable:true});
  else delete globalThis.sessionStorage;
});

function configureMissionChannel(overrides = {}) {
  globalThis.sessionStorage.setItem("ai-space.mission-channel.config.v1", JSON.stringify({
    owner:"owner", repo:"project", pr_number:2, mission_id:"mission-001", allowed_authors:["owner","chatgpt-bot","claude-bot"], role_accounts:{chatgpt:"chatgpt-bot",claude:"claude-bot",owner:"owner"}, ...overrides
  }));
}

function actions() {
  const entries = [];
  registerGitHubActions({register: item => entries.push(item)});
  return Object.fromEntries(entries.map(item => [item.name, item]));
}
const json = (value, status=200) => new Response(JSON.stringify(value), {status, headers:{"Content-Type":"application/json"}});

test("GitHub token is validated before session-only storage and never returned", async () => {
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.github.com/user");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer ghp_test_token_value_123456789");
    return json({login:"builder-user"});
  };
  const result = await connectGitHubToken("ghp_test_token_value_123456789");
  assert.deepEqual(result, {login:"builder-user"});
  assert.equal(globalThis.sessionStorage.getItem("ai-space.github-token.session.v1"), "ghp_test_token_value_123456789");
  assert.equal(JSON.stringify(result).includes("ghp_test"), false);
  assert.equal((await getGitHubConnectionStatus()).connected, true);
  assert.equal(disconnectGitHub(), true);
  assert.equal(globalThis.sessionStorage.getItem("ai-space.github-token.session.v1"), null);
});

test("GitHub connection failure never stores the supplied token", async () => {
  globalThis.fetch = async () => json({message:"Bad credentials"}, 401);
  await assert.rejects(connectGitHubToken("ghp_test_token_value_123456789"), /HTTP 401/);
  assert.equal(globalThis.sessionStorage.getItem("ai-space.github-token.session.v1"), null);
});

test("repository listing uses the connected token and returns bounded metadata", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.github.com/user/repos?sort=updated&per_page=30&visibility=all");
    assert.equal(init.headers.Authorization, "Bearer ghp_test_token_value_123456789");
    return json([{full_name:"owner/project",private:true,default_branch:"main",description:"A project",html_url:"https://github.com/owner/project",updated_at:"2026-12-27",owner:{},permissions:{admin:true},topics:["secret"]}]);
  };
  const result = await actions().github_list_repositories.execute({});
  assert.deepEqual(result, [{full_name:"owner/project",private:true,default_branch:"main",description:"A project",html_url:"https://github.com/owner/project",updated_at:"2026-12-27"}]);
  assert.equal(JSON.stringify(result).includes("permissions"), false);
});

test("repository tree listing discovers bounded project file paths", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  const registered=actions();
  globalThis.fetch=async url=>{
    if(url==="https://api.github.com/repos/owner/project")return json({default_branch:"main"});
    assert.equal(url,"https://api.github.com/repos/owner/project/git/trees/main?recursive=1");
    return json({truncated:false,tree:[
      {path:"README.md",type:"blob",size:100,sha:"a"},
      {path:"src/app.js",type:"blob",size:200,sha:"b"},
      {path:"src",type:"tree"}
    ]});
  };
  const result=await registered.github_list_files.execute({owner:"owner",repo:"project",max_files:1});
  assert.equal(result.branch,"main");
  assert.equal(result.truncated,true);
  assert.equal(result.total_files,2);
  assert.deepEqual(result.files,[{path:"README.md",size:100,sha:"a"}]);
});

test("file reader decodes UTF-8 content and returns the blob SHA", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  globalThis.fetch = async url => {
    assert.equal(url, "https://api.github.com/repos/owner/project/contents/src/main.js?ref=main");
    return json({type:"file",encoding:"base64",content:btoa("console.log('hello');"),path:"src/main.js",sha:"blob123",size:21});
  };
  const result = await actions().github_get_file.execute({owner:"owner",repo:"project",path:"src/main.js",ref:"main"});
  assert.equal(result.content, "console.log('hello');");
  assert.equal(result.sha, "blob123");
});

test("file writer requires an irreversible confirmation policy and commits UTF-8 content", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  const registered = actions();
  assert.equal(registered.github_write_file.effect, "irreversible");
  globalThis.fetch = async (url, init={}) => {
    if (url === "https://api.github.com/repos/owner/project") return json({default_branch:"main"});
    assert.equal(url, "https://api.github.com/repos/owner/project/contents/README.md");
    assert.equal(init.method, "PUT");
    const body = JSON.parse(init.body);
    assert.equal(body.message, "Update README");
    assert.equal(body.branch, "feature/docs");
    assert.equal(new TextDecoder().decode(Uint8Array.from(atob(body.content), c=>c.charCodeAt(0))), "# Hello 🌍");
    return json({content:{path:"README.md",sha:"blob456",html_url:"https://github.com/owner/project/blob/main/README.md"},commit:{sha:"commit789",html_url:"https://github.com/owner/project/commit/commit789"}});
  };
  const result = await registered.github_write_file.execute({owner:"owner",repo:"project",path:"README.md",message:"Update README",content:"# Hello 🌍",branch:"feature/docs"});
  assert.equal(result.written, true);
  assert.equal(result.commit_sha, "commit789");
  await assert.rejects(registered.github_write_file.execute({
    owner:"owner",repo:"project",path:".env",message:"Write secret",content:"TOKEN=bad",branch:"feature/docs"
  }),/Secret and credential/);
});

test("file reader blocks traversal and does not make a request", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json({}); };
  await assert.rejects(actions().github_get_file.execute({owner:"owner",repo:"project",path:"../secrets.env"}), /relative repository file path/);
  await assert.rejects(actions().github_get_file.execute({owner:"owner",repo:"project",path:".env"}), /Secret and credential/);
  assert.equal(calls, 0);
});

test("branch creation and workflow verification use bounded GitHub endpoints", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  const registered = actions();
  assert.equal(registered.github_create_branch.effect, "irreversible");
  const urls = [];
  globalThis.fetch = async (url, init={}) => {
    urls.push([url,init.method || "GET"]);
    if (url.endsWith("/repos/owner/project")) return json({default_branch:"main"});
    if (url.endsWith("/branches/main")) return json({commit:{sha:"base123"}});
    if (url.endsWith("/git/refs")) return json({object:{sha:"new123"},url:"https://api.github.com/repos/owner/project/git/refs/heads/feature/new"});
    if (url.includes("/actions/runs?per_page=5")) return json({workflow_runs:[{id:7,name:"CI",status:"completed",conclusion:"success",head_sha:"abc",event:"push",html_url:"https://github.com/owner/project/actions/runs/7",created_at:"2026-12-27"}]});
    throw new Error("Unexpected GitHub endpoint: "+url);
  };
  const created = await registered.github_create_branch.execute({owner:"owner",repo:"project",branch:"feature/new"});
  assert.equal(created.commit_sha, "new123");
  const runs = await registered.github_list_workflow_runs.execute({owner:"owner",repo:"project",limit:5});
  assert.equal(runs[0].conclusion, "success");
  assert.deepEqual(urls.map(x=>x[1]), ["GET","GET","POST","GET"]);
});

test("multi-file builder creates one atomic commit on a feature branch", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  const registered = actions();
  assert.equal(registered.github_commit_files.effect,"irreversible");
  const calls = [];
  globalThis.fetch = async (url,init={}) => {
    const method = init.method || "GET";
    calls.push([url,method]);
    if (url.endsWith("/repos/owner/project") && method==="GET") return json({default_branch:"main"});
    if (url.endsWith("/git/ref/heads/feature/build")) return json({object:{sha:"parent123"}});
    if (url.endsWith("/git/commits/parent123")) return json({tree:{sha:"base-tree"}});
    if (url.endsWith("/git/blobs")) return json({sha:"blob-"+calls.length});
    if (url.endsWith("/git/trees")) {
      const body=JSON.parse(init.body);
      assert.equal(body.base_tree,"base-tree");
      assert.equal(body.tree.length,2);
      return json({sha:"tree-new"});
    }
    if (url.endsWith("/git/commits") && method==="POST") return json({sha:"commit-new",html_url:"https://github.com/owner/project/commit/commit-new"});
    if (url.endsWith("/git/refs/heads/feature/build") && method==="PATCH") return json({ref:"refs/heads/feature/build"});
    throw new Error("Unexpected GitHub call: "+method+" "+url);
  };
  const result=await registered.github_commit_files.execute({
    owner:"owner",repo:"project",branch:"feature/build",message:"Build feature",
    files:[{path:"src/app.js",content:"export const app = true;"},{path:"README.md",content:"# App"}]
  });
  assert.equal(result.committed,true);
  assert.equal(result.commit_sha,"commit-new");
  assert.deepEqual(result.paths,["src/app.js","README.md"]);
  assert.equal(calls.length,8);
});

test("multi-file builder refuses the default branch and secret paths", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  const registered=actions();
  globalThis.fetch=async url=>json({default_branch:"main"});
  await assert.rejects(registered.github_commit_files.execute({
    owner:"owner",repo:"project",branch:"main",message:"Unsafe",files:[{path:"README.md",content:"# x"}]
  }),/feature branch/);
  await assert.rejects(registered.github_commit_files.execute({
    owner:"owner",repo:"project",branch:"feature/build",message:"Secret",files:[{path:".env",content:"SECRET=x"}]
  }),/Secret and credential/);
});

test("pull request creation is confirmation-gated and targets a feature branch", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  const registered=actions();
  const create=registered.github_create_pull_request;
  assert.equal(create.effect,"irreversible");
  const calls=[];
  globalThis.fetch=async (url,init={})=>{
    calls.push([url,init.method || "GET"]);
    if(url==="https://api.github.com/repos/owner/project") return json({default_branch:"main"});
    if(url==="https://api.github.com/repos/owner/project/pulls"){
      assert.equal(init.method,"POST");
      assert.deepEqual(JSON.parse(init.body),{
        title:"Add feature",head:"feature/add-feature",base:"main",body:"Summary for reviewers.",draft:true
      });
      return json({number:12,title:"Add feature",state:"open",draft:true,head:{ref:"feature/add-feature"},base:{ref:"main"},html_url:"https://github.com/owner/project/pull/12"});
    }
    throw new Error("Unexpected GitHub endpoint: "+url);
  };
  const result=await create.execute({
    owner:"owner",repo:"project",head:"feature/add-feature",title:" Add feature ",
    body:"Summary for reviewers.",draft:true
  });
  assert.deepEqual(result,{
    created:true,number:12,title:"Add feature",state:"open",draft:true,
    head:"feature/add-feature",base:"main",url:"https://github.com/owner/project/pull/12"
  });
  assert.deepEqual(calls,[
    ["https://api.github.com/repos/owner/project","GET"],
    ["https://api.github.com/repos/owner/project/pulls","POST"]
  ]);
});

test("pull request creation rejects default, identical, and blank-title branches before posting", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  const create=actions().github_create_pull_request;
  let posts=0;
  globalThis.fetch=async (url,init={})=>{
    if(url==="https://api.github.com/repos/owner/project") return json({default_branch:"main"});
    if(init.method==="POST") posts++;
    throw new Error("Unexpected GitHub endpoint: "+url);
  };
  await assert.rejects(create.execute({
    owner:"owner",repo:"project",head:"main",title:"Unsafe"
  }),/feature branch/);
  await assert.rejects(create.execute({
    owner:"owner",repo:"project",head:"feature/one",base:"feature/one",title:"No-op"
  }),/must differ/);
  await assert.rejects(create.execute({
    owner:"owner",repo:"project",head:"feature/one",title:"   "
  }),/cannot be blank/);
  assert.equal(posts,0);
});

test("GitHub tools refuse calls without a session connection", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json({}); };
  assert.deepEqual(await getGitHubConnectionStatus(), {connected:false});
  await assert.rejects(actions().github_list_repositories.execute({}), /GitHub is not connected/);
  assert.equal(calls, 0);
});

test("PR mission tools use the saved exact PR and post only the configured mission", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  const registered=actions();
  assert.equal(registered.github_list_pr_mission_comments.effect,"read");
  assert.equal(registered.github_post_pr_mission_comment.effect,"irreversible");
  const calls=[];
  globalThis.fetch=async (url,init={})=>{
    const method=init.method||"GET";
    calls.push([url,method]);
    if(url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    if(url === "https://api.github.com/user") return json({login:"chatgpt-bot"});
    if(url.endsWith("/issues/2/comments?per_page=10")) return json([{
      id:9,user:{login:"owner"},body:"hello",created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z",html_url:"https://github.com/owner/project/pull/2#issuecomment-9"
    }]);
    if(url.endsWith("/issues/2/comments?per_page=100")) return json([]);
    if(url.endsWith("/issues/2/comments") && method==="POST") {
      assert.match(JSON.parse(init.body).body,/aispace-mission/);
      return json({id:10,user:{login:"chatgpt-bot"},created_at:"2026-12-29T10:01:00Z",html_url:"https://github.com/owner/project/pull/2#issuecomment-10"});
    }
    throw new Error("Unexpected GitHub endpoint: "+method+" "+url);
  };
  const comments=await registered.github_list_pr_mission_comments.execute({limit:10});
  assert.equal(comments[0].id,9);
  const body = "```aispace-mission\n" + JSON.stringify({v:1,id:"msg-00000001",mission:"mission-001",from:"chatgpt",to:"claude",type:"task",body:"Review this change.",refs:[]}) + "\n```";
  const posted=await registered.github_post_pr_mission_comment.execute({body});
  assert.equal(posted.posted,true);
  assert.equal(posted.pr_number,2);
  assert.equal(posted.comment_id,10);
  assert.deepEqual(calls.map(x=>x[1]),["GET","GET","GET","GET","GET","POST"]);
  const wrongMission=body.replace("mission-001","mission-002");
  await assert.rejects(registered.github_post_pr_mission_comment.execute({body:wrongMission}),/configured mission ID/);
  await assert.rejects(registered.github_post_pr_mission_comment.execute({body:"ordinary comment"}),/exactly one aispace-mission/);
  assert.equal(calls.filter(x=>x[1]==="POST").length,1);
});

test("PR mission log reader uses the configured mission and approved accounts", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  const registered=actions();
  const message={v:1,id:"msg-00000001",mission:"mission-001",from:"claude",to:"chatgpt",type:"task",body:"Review this change.",refs:[]};
  const body = "```aispace-mission\n" + JSON.stringify(message) + "\n```";
  globalThis.fetch=async url=>{
    if(url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    if(url.endsWith("/issues/2/comments?per_page=100")) return json([{
      id:9,user:{login:"claude-bot"},body,created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z",html_url:"https://github.com/owner/project/pull/2#issuecomment-9"
    }]);
    throw new Error("Unexpected endpoint "+url);
  };
  const log=await registered.github_read_pr_mission_log.execute({});
  assert.equal(log.accepted.length,1);
  assert.equal(log.accepted[0].from,"claude");
  assert.match(log.trust,/never authorize actions/);
  globalThis.sessionStorage.removeItem("ai-space.mission-channel.config.v1");
  await assert.rejects(registered.github_read_pr_mission_log.execute({}),/Configure the exact PR/);
});

test("mission reader rejects unapproved authors, edits, other missions and replayed IDs", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  const registered=actions();
  const message={v:1,id:"msg-00000001",mission:"mission-001",from:"claude",to:"chatgpt",type:"task",body:"Review this change.",refs:[]};
  const body = "```aispace-mission\n" + JSON.stringify(message) + "\n```";
  const stamp="2026-12-29T10:00:00Z";
  const make=(id,overrides={})=>({id,user:{login:"claude-bot"},body:body.replace("msg-00000001",id),created_at:stamp,updated_at:stamp,html_url:"https://github.com/owner/project/pull/2#issuecomment-"+id,...overrides});
  globalThis.fetch=async url=>{
    if(url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    if(url.endsWith("/issues/2/comments?per_page=100")) return json([
      make("msg-00000001",{user:{login:"stranger"}}),
      make("msg-00000002",{updated_at:"2026-12-29T11:00:00Z"}),
      make("msg-00000003",{body:body.replace("mission-001","mission-002")}),
      make("msg-00000004"),
      make("msg-00000004")
    ]);
    throw new Error("Unexpected endpoint "+url);
  };
  const log=await registered.github_read_pr_mission_log.execute({owner:"owner",repo:"project"});
  assert.equal(log.accepted.length,1);
  assert.deepEqual(log.rejected.map(item=>item.reason),[
    "author not allowed","edited or undated comment","other mission","duplicate message ID"
  ]);
});

test("mission reader rejects a claimed role that does not match the authenticated GitHub commenter", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  const message={v:1,id:"msg-role001",mission:"mission-001",from:"claude",to:"chatgpt",type:"task",body:"Check role binding.",refs:[]};
  const body="\x60\x60\x60aispace-mission\n"+JSON.stringify(message)+"\n\x60\x60\x60";
  globalThis.fetch=async url=>url.endsWith("/pulls/2")
    ? json({number:2,state:"open"})
    : json([{body,user:{login:"chatgpt-bot"},created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z"}]);
  const log=await actions().github_read_pr_mission_log.execute({});
  assert.equal(log.accepted.length,0);
  assert.equal(log.rejected[0].reason,"GitHub account does not match claimed agent role");
});

test("mission channel status reports only visitor-saved non-secret settings", async () => {
  const registered=actions();
  assert.equal(registered.github_mission_channel_status.effect,"read");
  assert.equal((await registered.github_mission_channel_status.execute()).configured,false);
  configureMissionChannel({allowed_authors:["owner","chatgpt-bot","claude-bot"]});
  assert.deepEqual(await registered.github_mission_channel_status.execute(),{
    configured:true,owner:"owner",repo:"project",pr_number:2,mission_id:"mission-001",allowed_authors:["owner","chatgpt-bot","claude-bot"],role_accounts:{chatgpt:"chatgpt-bot",claude:"claude-bot",owner:"owner"}
  });
});


test("mission reply polling returns only an allowlisted, correlated reply", async () => {
  configureMissionChannel();
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  const message = (id, extra={}) => ({
    v:1,id,mission:"mission-001",from:"claude",to:"chatgpt",type:"message",body:"Handshake reply.",...extra
  });
  const block = value => "\x60\x60\x60aispace-mission\n" + JSON.stringify(value) + "\n\x60\x60\x60";
  globalThis.fetch = async url => {
    if (url === "https://api.github.com/repos/owner/project/pulls/2") return json({number:2,state:"open"});
    assert.equal(url, "https://api.github.com/repos/owner/project/issues/2/comments?per_page=100");
    return json([
      {body:block(message("msg-parent1",{from:"chatgpt",to:"claude"})),user:{login:"chatgpt-bot"},created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z"},
      {body:block(message("msg-reply01",{re:"msg-parent1"})),user:{login:"claude-bot"},created_at:"2026-12-29T10:01:00Z",updated_at:"2026-12-29T10:01:00Z"}
    ]);
  };
  const result = await actions().github_wait_for_pr_mission_reply.execute({
    reply_to:"msg-parent1",to:"chatgpt",wait_seconds:0
  });
  assert.equal(result.found,true);
  assert.equal(result.reply.id,"msg-reply01");
  assert.equal(result.reply.re,"msg-parent1");
  assert.equal(result.polls,1);
  assert.match(result.trust,/never authorize/);
});

test("mission reply polling rejects unknown parent IDs and invalid polling scope", async () => {
  configureMissionChannel();
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  globalThis.fetch = async url => url.endsWith("/pulls/2")
    ? json({number:2,state:"open"})
    : json([]);
  const wait = actions().github_wait_for_pr_mission_reply;
  await assert.rejects(wait.execute({reply_to:"msg-unknown1",to:"chatgpt",wait_seconds:0}),/not found/);
  assert.equal(wait.inputSchema.properties.wait_seconds.maximum,15);
});


test("mission reply polling returns a clean timeout when no correlated reply arrives", async () => {
  configureMissionChannel();
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  let commentReads = 0;
  const parent = {v:1,id:"msg-parent2",mission:"mission-001",from:"chatgpt",to:"claude",type:"message",body:"Please acknowledge."};
  const block = value => "```aispace-mission\n" + JSON.stringify(value) + "\n```";
  globalThis.fetch = async url => {
    if (url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    commentReads++;
    return json([{body:block(parent),user:{login:"chatgpt-bot"},created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z"}]);
  };
  const result = await actions().github_wait_for_pr_mission_reply.execute({
    reply_to:"msg-parent2",to:"chatgpt",wait_seconds:1
  });
  assert.equal(result.found,false);
  assert.equal(result.reply_to,"msg-parent2");
  assert.ok(commentReads >= 1);
  assert.ok(commentReads <= 2);
  assert.match(result.trust,/never authorize/);
});


test("mission posting refuses a GitHub token whose account does not own the claimed role", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  let posts = 0;
  globalThis.fetch = async (url, init={}) => {
    if (url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    if (url.endsWith("/issues/2/comments?per_page=100")) return json([]);
    if (url === "https://api.github.com/user") return json({login:"claude-bot"});
    if (init.method === "POST") posts++;
    throw new Error("Unexpected GitHub endpoint: "+url);
  };
  const body = "```aispace-mission\n" + JSON.stringify({
    v:1,id:"msg-post001",mission:"mission-001",from:"chatgpt",to:"claude",
    type:"task",body:"Review this change.",refs:[]
  }) + "\n```";
  await assert.rejects(actions().github_post_pr_mission_comment.execute({body}),/not the authenticated account assigned/);
  assert.equal(posts,0);
});

test("mission channel rejects duplicate role accounts and roles outside the allowlist", async () => {
  configureMissionChannel({role_accounts:{chatgpt:"same-bot",claude:"same-bot",owner:"owner"},allowed_authors:["owner","same-bot"]});
  const duplicate = await actions().github_mission_channel_status.execute({});
  assert.equal(duplicate.configured,false);
  configureMissionChannel({role_accounts:{chatgpt:"chatgpt-bot",claude:"claude-bot",owner:"outside-owner"},allowed_authors:["owner","chatgpt-bot","claude-bot"]});
  const outside = await actions().github_mission_channel_status.execute({});
  assert.equal(outside.configured,false);
});

test("mission posting rejects reused IDs and replies with the wrong role direction",async()=>{
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  const registered=actions();
  const parent={v:1,id:"msg-parent01",mission:"mission-001",from:"chatgpt",to:"claude",type:"task",body:"Review the gateway.",refs:[]};
  const block=value=>"\x60\x60\x60aispace-mission\n"+JSON.stringify(value)+"\n\x60\x60\x60";
  const comments=[{user:{login:"chatgpt-bot"},body:block(parent),created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z"}];
  let posts=0;
  globalThis.fetch=async(url,init={})=>{
    if(url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    if(url.endsWith("/issues/2/comments?per_page=100")) return json(comments);
    if(url==="https://api.github.com/user") return json({login:"chatgpt-bot"});
    if(init.method==="POST"){posts++;return json({id:99,user:{login:"chatgpt-bot"}});}
    throw new Error("Unexpected GitHub endpoint: "+url);
  };
  const duplicate={...parent,to:"owner"};
  await assert.rejects(registered.github_post_pr_mission_comment.execute({body:block(duplicate)}),/already been used/);
  const wrongDirection={v:1,id:"msg-reply001",mission:"mission-001",from:"chatgpt",to:"claude",type:"message",body:"Replying in the wrong direction.",refs:[],re:"msg-parent01"};
  await assert.rejects(registered.github_post_pr_mission_comment.execute({body:block(wrongDirection)}),/inverse of the referenced message/);
  const selfMessage={v:1,id:"msg-self0001",mission:"mission-001",from:"chatgpt",to:"chatgpt",type:"message",body:"Self message.",refs:[]};
  await assert.rejects(registered.github_post_pr_mission_comment.execute({body:block(selfMessage)}),/fields are invalid/);
  assert.equal(posts,0);
});

test("mission channel refuses to silently truncate history beyond 100 PR comments",async()=>{
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1","ghp_test_token_value_123456789");
  configureMissionChannel();
  const registered=actions();
  const many=Array.from({length:100},(_,i)=>({body:"ordinary comment "+i,user:{login:"stranger"},created_at:"2026-12-29T10:00:00Z",updated_at:"2026-12-29T10:00:00Z"}));
  let posts=0;
  globalThis.fetch=async(url,init={})=>{
    if(url.endsWith("/pulls/2")) return json({number:2,state:"open"});
    if(url.endsWith("/issues/2/comments?per_page=100")) return json(many);
    if(url.endsWith("/issues/2/comments?per_page=100&page=2")) return json([{body:"more comments"}]);
    if(url==="https://api.github.com/user") return json({login:"chatgpt-bot"});
    if(init.method==="POST"){posts++;return json({id:101,user:{login:"chatgpt-bot"}});}
    throw new Error("Unexpected GitHub endpoint: "+url);
  };
  await assert.rejects(registered.github_read_pr_mission_log.execute({}),/exceeds the 100-comment verification window/);
  const message={v:1,id:"msg-cap0001",mission:"mission-001",from:"chatgpt",to:"claude",type:"message",body:"Do not truncate this history.",refs:[]};
  const body="\x60\x60\x60aispace-mission\n"+JSON.stringify(message)+"\n\x60\x60\x60";
  await assert.rejects(registered.github_post_pr_mission_comment.execute({body}),/exceeds the 100-comment verification window/);
  assert.equal(posts,0);
});
