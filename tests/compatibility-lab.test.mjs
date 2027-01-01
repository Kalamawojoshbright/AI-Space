import test from "node:test";
import assert from "node:assert/strict";
import { assessToolCompatibility, listCompatibilityProfiles } from "../compatibility-lab.js";

test("unknown tools are not treated as compatible", () => {
  const result = assessToolCompatibility("not-in-atlas", { available: ["server-runtime"] });
  assert.equal(result.status, "unknown-tool");
  assert.equal(result.compatible, null);
});

test("missing required capabilities block a prototype", () => {
  const result = assessToolCompatibility("browser-use", { available: ["server-runtime"] });
  assert.equal(result.status, "blocked-by-declared-requirements");
  assert.ok(result.missingRequirements.includes("browser-runtime"));
  assert.equal(result.adoptionDecision, "not-approved");
});

test("declared requirements produce prototype readiness, not certification", () => {
  const result = assessToolCompatibility("fastmcp", { available: ["server-runtime", "mcp-transport"] });
  assert.equal(result.status, "ready-for-isolated-prototype");
  assert.equal(result.compatible, true);
  assert.match(result.assessmentMethod, /not an execution test/);
  assert.ok(result.validationPlan.length >= 2);
});

test("missing environment inventory remains unknown", () => {
  const result = assessToolCompatibility("langgraph");
  assert.equal(result.status, "needs-environment-inventory");
  assert.equal(result.compatible, null);
});

test("profiles expose required and optional capabilities", () => {
  const result = listCompatibilityProfiles();
  assert.equal(result.name, "AI Space Compatibility Lab");
  assert.ok(result.profiles.some(item => item.toolId === "activepieces"));
});
