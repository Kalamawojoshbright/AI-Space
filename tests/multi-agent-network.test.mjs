import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const config=JSON.parse(readFileSync(new URL("../ai_space.hocon",import.meta.url),"utf8"));
const manifest=JSON.parse(readFileSync(new URL("../agent-manifest.json",import.meta.url),"utf8"));

test("AI Space exposes a front agent and a dedicated software builder",()=>{
  const names=config.tools.map(agent=>agent.name);
  assert.deepEqual(names,["ai_space_guide","ai_space_builder"]);
  const guide=config.tools[0];
  const builder=config.tools[1];
  assert.equal(manifest.networks[0].front_man,"ai_space_guide");
  assert.ok(guide.tools.includes("ai_space_builder"));
  assert.ok(builder.tools.includes("website_github_list_files"));
  assert.ok(builder.tools.includes("website_github_commit_files"));
  assert.ok(builder.tools.includes("website_github_list_workflow_runs"));
  assert.match(builder.instructions,/feature branch/i);
  assert.match(builder.instructions,/visitor confirmation/i);
  assert.match(guide.instructions,/multi-step goals the visitor asks me to carry out/i);
  assert.match(guide.instructions,/create a queued run/i);
  assert.match(guide.instructions,/actual tool name, bounded result summary and evidence summary/i);
  assert.match(guide.instructions,/Do not create missions or runs for simple questions/i);
});
