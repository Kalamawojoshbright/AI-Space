import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const config=JSON.parse(readFileSync(new URL("../ai_space.hocon",import.meta.url),"utf8"));
const manifest=JSON.parse(readFileSync(new URL("../agent-manifest.json",import.meta.url),"utf8"));

test("AI Space exposes a front agent and a dedicated software builder",()=>{
  const names=config.tools.map(agent=>agent.name);
  assert.deepEqual(names,["ai_space_guide","ai_space_builder","ai_space_architect","ai_space_reviewer","ai_space_tester","ai_space_researcher"]);
  const guide=config.tools[0];
  const builder=config.tools[1];
  assert.equal(manifest.networks[0].front_man,"ai_space_guide");
  assert.ok(guide.tools.includes("ai_space_builder"));
  assert.ok(guide.tools.includes("ai_space_architect"));
  assert.ok(guide.tools.includes("ai_space_reviewer"));
  assert.ok(guide.tools.includes("ai_space_tester"));
  assert.ok(guide.tools.includes("website_team_create_room"));
  assert.match(guide.instructions,/shared team room/i);
  assert.ok(builder.tools.includes("website_github_list_files"));
  assert.ok(builder.tools.includes("website_github_commit_files"));
  assert.ok(builder.tools.includes("website_github_create_pull_request"));
  assert.ok(builder.tools.includes("website_github_list_workflow_runs"));
  assert.match(builder.instructions,/feature branch/i);
  assert.match(builder.instructions,/visitor confirmation/i);
  assert.match(builder.instructions,/Never merge a pull request/i);
  assert.ok(builder.tools.includes("website_team_read_room"));
  assert.ok(config.tools.find(agent=>agent.name==="ai_space_reviewer").tools.includes("website_github_get_file"));
  assert.ok(config.tools.find(agent=>agent.name==="ai_space_tester").tools.includes("website_github_list_workflow_runs"));
  assert.match(guide.instructions,/multi-step task the visitor asks me to execute/i);
  assert.match(guide.instructions,/local mission and checklist/i);
  assert.match(guide.instructions,/real tool name, result summary and evidence/i);
  assert.match(guide.instructions,/For simple questions, answer directly/i);
});

test("front-agent instructions stay within budget and route Agent Customs with consent",()=>{
  const guide=config.tools.find(agent=>agent.name==="ai_space_guide");
  let expanded=guide.instructions;
  for(const [name,value] of Object.entries(config.commondefs.replacement_strings)){
    expanded=expanded.replaceAll(`{${name}}`,value);
  }
  assert.doesNotMatch(expanded, /\\{[A-Za-z0-9_]+\\}/, "all instruction placeholders must resolve");
  assert.ok(expanded.length<=5000, `expanded guide is ${expanded.length} characters`);
  assert.match(guide.instructions,/only for a requested security review after approval/);
  assert.match(guide.instructions,/agent_customs_agent_customs once/);
  assert.match(guide.instructions,/website_get_agent_customs_link/);
});

