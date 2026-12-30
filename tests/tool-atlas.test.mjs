import test from "node:test";
import assert from "node:assert/strict";
import { getOpenToolCatalog, recommendOpenTools } from "../tool-atlas.js";

test("Tool Atlas returns curated entries with honest licence and security status", () => {
  const result = getOpenToolCatalog();
  assert.equal(result.name, "AI Space Tool Atlas");
  assert.ok(result.total >= 4);
  assert.ok(result.entries.every(item => item.licenceStatus === "not-yet-verified"));
  assert.ok(result.entries.every(item => item.securityStatus === "not-audit-certified"));
});

test("Tool Atlas filters projects by capability keywords", () => {
  const result = getOpenToolCatalog("browser automation");
  assert.ok(result.entries.some(item => item.id === "browser-use"));
});

test("recommendations expose matched terms and do not pretend to benchmark tools", () => {
  const result = recommendOpenTools("browser automation and website navigation");
  assert.equal(result.method, "transparent keyword overlap; not a benchmark or quality score");
  assert.equal(result.recommendations[0].id, "browser-use");
  assert.ok(result.recommendations[0].matchedTerms.includes("browser"));
  assert.ok(result.nextChecks.some(item => item.includes("licence")));
});

test("empty tasks return no recommendations", () => {
  assert.deepEqual(recommendOpenTools("  ").recommendations, []);
});
