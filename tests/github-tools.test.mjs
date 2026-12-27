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

test("file reader decodes UTF-8 content and returns the blob SHA", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  globalThis.fetch = async url => {
    assert.equal(url, "https://api.github.com/repos/owner/project/contents/src%2Fmain.js?ref=main");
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
  globalThis.fetch = async (url, init) => {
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
});

test("file reader blocks traversal and does not make a request", async () => {
  globalThis.sessionStorage.setItem("ai-space.github-token.session.v1", "ghp_test_token_value_123456789");
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json({}); };
  await assert.rejects(actions().github_get_file.execute({owner:"owner",repo:"project",path:"../secrets.env"}), /relative repository file path/);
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

test("GitHub tools refuse calls without a session connection", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json({}); };
  assert.deepEqual(await getGitHubConnectionStatus(), {connected:false});
  await assert.rejects(actions().github_list_repositories.execute({}), /GitHub is not connected/);
  assert.equal(calls, 0);
});
