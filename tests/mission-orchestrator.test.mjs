import test from "node:test";
import assert from "node:assert/strict";
import { buildMissionTeamPlan } from "../mission-orchestrator.js";

const assignments = [
  { title:"Research the problem", role:"researcher", provider:"gemini", expectedOutput:"Source-backed findings" },
  { title:"Design the solution", role:"architect", provider:"none", dependsOn:[0], expectedOutput:"Architecture and interfaces" },
  { title:"Implement the feature", role:"builder", provider:"claude", dependsOn:[1], expectedOutput:"Code changes and test notes" },
  { title:"Review and verify", role:"reviewer", provider:"deepseek", dependsOn:[2], expectedOutput:"Findings and validation evidence" }
];

test("creates an ordered specialist plan with explicit unverified provider status", () => {
  const plan = buildMissionTeamPlan({ goal:"Build a safe feature", assignments });
  assert.equal(plan.protocol, "ai-space-team-plan/v1");
  assert.equal(plan.status, "proposal-only");
  assert.equal(plan.executionStarted, false);
  assert.equal(plan.steps.length, 4);
  assert.equal(plan.steps[0].providerConnection, "not-verified");
  assert.equal(plan.steps[0].agentIdentity, "unverified");
  assert.deepEqual(plan.steps[2].dependsOn, ["team-step-2"]);
});

test("rejects forward dependencies and cycles", () => {
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"First", role:"researcher", expectedOutput:"Findings", dependsOn:[1] },
    { title:"Second", role:"builder", expectedOutput:"Code" }
  ]}), /earlier steps/);
});

test("rejects unsupported roles and providers", () => {
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"One", role:"manager", expectedOutput:"Plan" },
    { title:"Two", role:"builder", expectedOutput:"Code" }
  ]}), /Unsupported specialist role/);
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"One", role:"researcher", provider:"random-ai", expectedOutput:"Plan" },
    { title:"Two", role:"builder", expectedOutput:"Code" }
  ]}), /Unsupported provider preset/);
});

test("requires unique titles and bounded assignment count", () => {
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"Same", role:"researcher", expectedOutput:"Findings" },
    { title:"Same", role:"builder", expectedOutput:"Code" }
  ]}), /unique/);
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[assignments[0]] }), /between 2 and 12/);
});
