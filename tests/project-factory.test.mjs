import test from "node:test";
import assert from "node:assert/strict";
import { createProjectBlueprint, validateProjectBlueprint } from "../project-factory.js";

test("creates a five-stage project blueprint with dependency-ordered specialists", () => {
  const blueprint = createProjectBlueprint({
    idea: "Build a low-data learning platform for rural students",
    targetUsers: "Secondary school learners in Uganda",
    constraints: ["Phone-first", "Low data", "Free tools"],
    successCriteria: ["Works on Android", "Loads on weak networks", "Has offline lessons"]
  });
  assert.equal(blueprint.protocol, "ai-space-project-blueprint/v1");
  assert.equal(blueprint.status, "proposal-only");
  assert.equal(blueprint.executionStarted, false);
  assert.equal(blueprint.providerCallsMade, 0);
  assert.equal(blueprint.externalWritesMade, 0);
  assert.equal(blueprint.stages.length, 5);
  assert.deepEqual(blueprint.teamPlan.steps.map(step => step.role), ["researcher", "architect", "builder", "tester", "reviewer"]);
  assert.deepEqual(blueprint.teamPlan.steps.map(step => step.providerPreset), ["gemini", "kimi", "claude", "deepseek", "grok"]);
  assert.ok(blueprint.teamPlan.steps.every(step => step.providerConnection === "not-verified" && step.agentIdentity === "unverified"));
  assert.deepEqual(blueprint.providerStrategy.map(item => item.connectionStatus), ["not-verified", "not-verified", "not-verified", "not-verified", "not-verified"]);
  assert.deepEqual(blueprint.teamPlan.steps[4].dependsOn, ["team-step-4"]);
  assert.equal(validateProjectBlueprint(blueprint).status, "valid-proposal");
});

test("normalizes duplicate constraints and success criteria", () => {
  const blueprint = createProjectBlueprint({
    idea: "Create a community marketplace for local farmers",
    constraints: ["Phone first", "phone first", "Low data"],
    successCriteria: ["Secure payments", "Secure payments"]
  });
  assert.deepEqual(blueprint.project.constraints, ["Phone first", "Low data"]);
  assert.deepEqual(blueprint.project.successCriteria, ["Secure payments"]);
});

test("rejects short or missing project ideas", () => {
  assert.throws(() => createProjectBlueprint({ idea: "AI" }), /at least 8 characters/);
  assert.throws(() => createProjectBlueprint({}), /at least 8 characters/);
});

test("rejects tampered, started or incomplete blueprints", () => {
  const blueprint = createProjectBlueprint({ idea: "Build a useful public transport tracker" });
  assert.throws(() => validateProjectBlueprint({ ...blueprint, executionStarted: true }), /unstarted/);
  assert.throws(() => validateProjectBlueprint({ ...blueprint, providerCallsMade: 1 }), /unstarted/);
  assert.throws(() => validateProjectBlueprint({ ...blueprint, stages: [] }), /incomplete/);
  assert.throws(() => validateProjectBlueprint(null), /object is required/);
});

test("caps optional project metadata to safe bounded lists", () => {
  const blueprint = createProjectBlueprint({
    idea: "Build a lightweight business inventory tool",
    constraints: Array.from({ length: 12 }, (_, i) => "Constraint " + i),
    successCriteria: Array.from({ length: 12 }, (_, i) => "Criterion " + i)
  });
  assert.equal(blueprint.project.constraints.length, 8);
  assert.equal(blueprint.project.successCriteria.length, 8);
});

test("rejects provider identity or connection claims injected into a project plan", () => {
  const blueprint = createProjectBlueprint({ idea: "Build a safe community health information portal" });
  const connected = structuredClone(blueprint);
  connected.teamPlan.steps[0].providerConnection = "connected";
  assert.throws(() => validateProjectBlueprint(connected), /routing must preserve/);
  const attributed = structuredClone(blueprint);
  attributed.providerStrategy[0].identityStatus = "verified";
  assert.throws(() => validateProjectBlueprint(attributed), /routing must preserve/);
  const mismatchedStage = structuredClone(blueprint);
  mismatchedStage.stages[0].providerPreset = "claude";
  assert.throws(() => validateProjectBlueprint(mismatchedStage), /dependency order/);
});
