import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const script=readFileSync(new URL("../site.js",import.meta.url),"utf8");
const manifest=JSON.parse(readFileSync(new URL("../agent-manifest.json",import.meta.url),"utf8"));
const hocon=JSON.parse(readFileSync(new URL("../ai_space.hocon",import.meta.url),"utf8"));

test("AI Space exposes a shareable no-API agent connection",()=>{
  assert.match(html,/id="agent-connect-title">Connect another AI to AI Space/);
  assert.match(html,/id="ai-space-network-link"/);
  assert.match(html,/id="copy-ai-space-link"/);
  assert.match(html,/id="copy-ai-space-prompt"/);
  assert.match(script,/new URL\("\.\/ai_space\.network\.json", window\.location\.href\)/);
  assert.match(script,/using your own runtime and model/);
  assert.match(script,/Do not ask for an AI Space API key/);
  assert.match(script,/manual relay/);
});

test("the shared link targets the published AI Space front agent",()=>{
  assert.equal(manifest.linking.protocol,"ai-space-link/v1");
  assert.equal(manifest.linking.exports[0].network,"ai_space");
  assert.equal(manifest.linking.exports[0].front_man,"ai_space_guide");
  assert.equal(manifest.agent_mcp.available,false);
});

test("evaluation backup controls are present and wired to local export and restore",()=>{
  assert.match(html,/id="evaluation-backup-export"/);
  assert.match(html,/id="evaluation-backup-file"/);
  assert.match(html,/id="evaluation-backup-mode"/);
  assert.match(script,/exportEvaluationBackup\(\)/);
  assert.match(script,/importEvaluationBackup\(\{backup:await file\.text\(\),mode\}\)/);
  assert.ok(manifest.actions.agentTools.includes("evaluation_export_backup"));
  assert.ok(manifest.actions.agentTools.includes("evaluation_import_backup"));
});

test("evaluation backup actions are published to the front-agent tool list",()=>{
  const frontAgent=hocon.tools.find(tool=>tool.name==="ai_space_guide");
  assert.ok(frontAgent);
  assert.ok(frontAgent.tools.includes("website_evaluation_export_backup"));
  assert.ok(frontAgent.tools.includes("website_evaluation_import_backup"));
  assert.match(frontAgent.instructions,/backups contain pasted AI responses/);
  assert.match(frontAgent.instructions,/Default to merge for restore/);
});

test("team backup controls are wired and the front agent can use the backup actions",()=>{
  const frontAgent=hocon.tools.find(tool=>tool.name==="ai_space_guide");
  assert.match(html,/id="team-backup-export"/);
  assert.match(html,/id="team-backup-file"/);
  assert.match(html,/id="team-backup-mode"/);
  assert.match(script,/exportTeamBackup\(\)/);
  assert.match(script,/importTeamBackup\(\{backup:await file\.text\(\),mode\}\)/);
  assert.ok(manifest.actions.agentTools.includes("team_export_backup"));
  assert.ok(manifest.actions.agentTools.includes("team_import_backup"));
  assert.ok(frontAgent.tools.includes("website_team_export_backup"));
  assert.ok(frontAgent.tools.includes("website_team_import_backup"));
  assert.match(frontAgent.instructions,/Imported messages remain self-reported/);
});
test("chat exposes a one-tap entry to blind agent evaluation",()=>{
  assert.match(html,/Compare AI agents on the same task/);
  assert.match(html,/data-prompt="Help me compare two or more AI agents fairly/);
  const frontAgent=hocon.tools.find(tool=>tool.name==="ai_space_guide");
  assert.match(frontAgent.instructions,/website_evaluation_list_benchmarks/);
  assert.match(frontAgent.instructions,/website_evaluation_get_handoff_packet/);
  assert.match(frontAgent.instructions,/website_evaluation_reveal_results/);
  for (const name of ["website_evaluation_list_benchmarks","website_evaluation_start_session","website_evaluation_get_handoff_packet","website_evaluation_submit_response","website_evaluation_review_response","website_evaluation_reveal_results"]) {
    assert.ok(frontAgent.tools.includes(name), "front agent lacks "+name);
  }
  assert.match(frontAgent.instructions,/Never contact providers or claim identity/);
});
