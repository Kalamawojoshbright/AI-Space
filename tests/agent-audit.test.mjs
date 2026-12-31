import test from "node:test";
import assert from "node:assert/strict";
import { getAgentDirectory, inspectAgentSite } from "../agent-audit.js";

const originalFetch = globalThis.fetch;
const directoryMarkdown = [
  "# Agentic Websites",
  "| URL | Name | Description | DevPost Team | Agent URL |",
  "|---|---|---|---|---|",
  "|https://example.test/|Example Agent|Research and summarise public reports.|Team A|[Link](https://example.test/example.network.json)|",
  "|https://plain.test/|Plain Agent|Explains public documents.|Team B|[Link](https://plain.test/plain.network.json)|"
].join("\n");

function mockFetch(handler) {
  globalThis.fetch = async (url, options) => handler(String(url), options);
}
function jsonResponse(value) {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}
test.afterEach(() => { globalThis.fetch = originalFetch; });

test("directory parser reads official rows and declared network links", async () => {
  mockFetch(async () => new Response(directoryMarkdown, {status:200}));
  const result = await getAgentDirectory();
  assert.equal(result.live, true);
  assert.equal(result.total, 2);
  assert.equal(result.entries[0].name, "Example Agent");
  assert.equal(result.entries[0].networkUrl, "https://example.test/example.network.json");
});

test("directory query filters names and descriptions", async () => {
  mockFetch(async () => new Response(directoryMarkdown, {status:200}));
  const result = await getAgentDirectory("documents");
  assert.equal(result.total, 2);
  assert.equal(result.matched, 1);
  assert.equal(result.entries[0].name, "Plain Agent");
});

test("inspector rejects insecure and private URL inputs before fetching", async () => {
  let calls = 0;
  mockFetch(async () => { calls++; return new Response("{}", {status:200}); });
  await assert.rejects(inspectAgentSite("http://example.test/"), /HTTPS/);
  await assert.rejects(inspectAgentSite("https://192.168.1.20/"), /private network/);
  await assert.rejects(inspectAgentSite("https://user:pass@example.test/"), /credentials/);
  assert.equal(calls, 0);
});

test("inspector verifies readable manifest and same-origin network structure", async () => {
  const manifest = {
    brand: "Example Agent",
    networks: [{name:"example",front_man:"guide",hocon:"./example.network.json"}],
    allowed_peers: [],
    peer_policy: {mode:"closed"}
  };
  const network = {
    tools: [{
      name:"guide",
      function:{parameters:{type:"object",properties:{}}},
      instructions:"Answer using public information.",
      tools:[{name:"lookup"}]
    }]
  };
  mockFetch(async url => {
    if (url === "https://example.test/agent-manifest.json") return jsonResponse(manifest);
    if (url === "https://example.test/example.network.json") return jsonResponse(network);
    return new Response("not found", {status:404});
  });
  const result = await inspectAgentSite("https://example.test/");
  assert.equal(result.status, "STATIC PASS");
  assert.equal(result.brand, "Example Agent");
  assert.equal(result.validNetworks, 1);
  assert.equal(result.networks[0].frontTools, 1);
});

test("inspector refuses a network file hosted on another origin", async () => {
  const manifest = {
    networks: [{name:"remote",front_man:"guide",hocon:"https://other.test/network.json"}],
    peer_policy: {mode:"closed"}
  };
  mockFetch(async url => {
    if (url === "https://example.test/agent-manifest.json") return jsonResponse(manifest);
    throw new Error("Unexpected network request");
  });
  const result = await inspectAgentSite("https://example.test/");
  assert.equal(result.status, "PARTIAL");
  assert.match(result.networks[0].detail, /same origin/);
});


test("task matching returns transparent keyword evidence, not trust scores", async () => {
  mockFetch(async () => new Response(directoryMarkdown, {status:200}));
  const { recommendAgentsForTask } = await import("../agent-audit.js");
  const result = await recommendAgentsForTask("explain public documents");
  assert.equal(result.candidates[0].name, "Plain Agent");
  assert.deepEqual(result.candidates[0].matchedTerms, ["public","documents"]);
  assert.match(result.method, /keyword overlap/i);
  assert.ok(result.limitations.some(item => item.includes("not performance recommendations")));
});


test("public bridge exposes only explicitly read-only website actions", async () => {
  const { registerActions } = await import("../bridge/bridge-actions.js");
  const registered = [];
  registerActions({register: action => registered.push(action)});
  assert.deepEqual(registered.map(action => action.name), [
    "get_agent_directory",
    "recommend_agents_for_task",
    "inspect_agent_site"
  ]);
  for (const action of registered) {
    assert.equal(action.effect, action.name === "inspect_agent_site" ? "write" : "read");
    assert.equal(action.availability, "bridge");
    assert.deepEqual(action.callerOrigins, ["*"]);
  }
});


test("local site actions require approval before contacting arbitrary websites", async () => {
  const { registerActions } = await import("../site-actions.js");
  const registered = [];
  registerActions({register: action => registered.push(action)});
  const inspect = registered.find(action => action.name === "inspect_agent_site");
  assert.equal(inspect.effect, "irreversible");
  assert.equal(registered.find(action => action.name === "get_agent_directory").effect, "read");
  assert.equal(registered.find(action => action.name === "recommend_agents_for_task").effect, "read");
  assert.equal(registered.find(action => action.name === "get_agent_customs_link").effect, "read");
  assert.equal(registered.find(action => action.name === "get_local_learning_summary").effect, "read");
  assert.equal((await registered.find(action => action.name === "get_agent_customs_link").execute()).networkUrl, "https://montbaga.github.io/agent-customs/agent_customs");
});


test("assistant manifest exposes discovery tools but not arbitrary website fetching", async () => {
  const manifest = JSON.parse((await import("node:fs/promises")).readFile
    ? await (await import("node:fs/promises")).readFile(new URL("../agent-manifest.json", import.meta.url), "utf8")
    : "{}");
  assert.deepEqual(manifest.actions.agentTools, ["mcp_connection_status","mcp_list_tools","mcp_call_tool","get_agent_directory","recommend_agents_for_task","get_agent_customs_link","get_local_learning_summary","inspect_agent_site","github_connection_status","github_list_repositories","github_list_files","github_get_file","github_create_branch","github_write_file","github_commit_files","github_list_workflow_runs","github_mission_channel_status","github_list_pr_mission_comments","github_read_pr_mission_log","github_wait_for_pr_mission_reply","github_post_pr_mission_comment","browser_connection_status","browser_list_tabs","browser_read_page","browser_open_page","browser_search_web","browser_navigate_same_site","browser_click_link","list_missions","create_mission","add_mission_step","update_mission_step","update_mission_status","list_mission_runs","create_mission_run","update_mission_run_step","update_mission_run_status","team_list_rooms","team_create_room","team_post_message","team_read_room","team_assign_task","team_update_task","team_submit_artifact","team_close_room","discover_open_tools","recommend_open_tools","list_compatibility_profiles","assess_tool_compatibility","list_integration_evidence","get_integration_summary","issue_agent_identity_challenge","verify_agent_identity_proof","list_agent_identity_proofs","verify_signed_mission_receipt","list_signed_mission_receipts","create_mission_receipt_draft"]);
});


test("directory exposes manual and periodic refresh without clearing current filters", async () => {
  const fs = await import("node:fs/promises");
  const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
  const js = await fs.readFile(new URL("../site.js", import.meta.url), "utf8");
  assert.match(html, /id="directory-refresh"/);
  assert.match(js, /startDirectory\(\{silent:true\}\)/);
  assert.match(js, /5 \* 60 \* 1000/);
  assert.match(js, /applyDirectoryFilters\(\)/);
});


test("task matching uses explicit capability synonyms and exposes the evidence", async () => {
  const synonymDirectory = [
    "| URL | Name | Description | DevPost Team | Agent URL |",
    "|---|---|---|---|---|",
    "|https://security.test/|Public Desk|Audits software vulnerabilities and privacy risks.|Team S|[Link](https://security.test/security.network.json)|",
    "|https://writing.test/|Writing Desk|Drafts letters and translates documents.|Team W|[Link](https://writing.test/writing.network.json)|"
  ].join("\n");
  mockFetch(async () => new Response(synonymDirectory, {status:200}));
  const { recommendAgentsForTask } = await import("../agent-audit.js");
  const result = await recommendAgentsForTask("threat review");
  assert.equal(result.candidates[0].name, "Public Desk");
  assert.ok(result.candidates[0].matchEvidence.some(item =>
    item.queryTerm === "threat" && item.matchedTerm === "audits" && item.matchType === "capability synonym"
  ));
  assert.match(result.method, /capability-synonym/);
  assert.ok(result.limitations.some(item => item.includes("false matches")));
});


test("inspector maps declared external peers against the manifest without contacting them", async () => {
  const manifest = {
    networks: [{name:"guide",front_man:"guide",hocon:"./guide.network.json"}],
    allowed_peers: ["https://partner.test"],
    peer_policy: {mode:"closed",deny_origins:["https://blocked.test"]}
  };
  const network = {
    tools: [{
      name:"guide",
      function:{parameters:{type:"object",properties:{}}},
      instructions:"Use published data only.",
      tools:["https://partner.test/partner_network","https://blocked.test/blocked_network","https://unknown.test/unknown_network"]
    }]
  };
  mockFetch(async url => {
    if (url === "https://example.test/agent-manifest.json") return jsonResponse(manifest);
    if (url === "https://example.test/guide.network.json") return jsonResponse(network);
    throw new Error("External peers must not be contacted during static inspection: " + url);
  });
  const result = await inspectAgentSite("https://example.test/");
  assert.equal(result.peerReferences.length, 3);
  assert.equal(result.peerReferences[0].policyStatus, "allowed");
  assert.equal(result.peerReferences[1].policyStatus, "denied");
  assert.equal(result.peerReferences[2].policyStatus, "not-allowlisted");
  assert.ok(result.checks.some(item => item.label === "Declared external peer references"));
});


test("discovery can prepare a security review but leaves sending and consent to the visitor", async () => {
  const fs = await import("node:fs/promises");
  const js = await fs.readFile(new URL("../site.js", import.meta.url), "utf8");
  assert.match(js, /prepareSecurityReview/);
  assert.match(js, /Review only this public network; do not call its peers:/);
  assert.match(js, /Check the URL and press Send/);
  assert.match(js, /consent before contacting Agent Customs/);
  assert.doesNotMatch(js, /\$\("#ns-send"\)\.click\(\)/);
});


test("overview offers a consent-gated self-review handoff", async () => {
  const fs = await import("node:fs/promises");
  const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
  const js = await fs.readFile(new URL("../site.js", import.meta.url), "utf8");
  assert.match(html, /id="prepare-own-review"/);
  assert.match(js, /prepareSecurityReview\("https:\/\/ai-space-6xp\.pages\.dev\/ai_space\.network\.json"\)/);
  assert.match(js, /Review only this public network; do not call its peers:/);
});

test("mission channel UI requires an exact PR, mission ID and approved GitHub accounts", async () => {
  const fs = await import("node:fs/promises");
  const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
  const js = await fs.readFile(new URL("../site.js", import.meta.url), "utf8");
  assert.match(html, /id="mission-repo-owner"/);
  assert.match(html, /id="mission-repo-name"/);
  assert.match(html, /id="mission-pr-number"/);
  assert.match(html, /id="mission-id"/);
  assert.match(html, /id="mission-allowed-authors"/);
  assert.match(html, /id="mission-channel-save"/);
  assert.match(js, /ai-space\.mission-channel\.config\.v1/);
  assert.match(html, /Approved GitHub logins/);
});
