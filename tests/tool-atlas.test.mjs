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

test("Tool Atlas includes source-reviewed projects with accurate licence caveats", () => {
  const result = getOpenToolCatalog();
  const sdk = result.entries.find(item => item.id === "mcp-typescript-sdk");
  const graph = result.entries.find(item => item.id === "langgraph-js");
  const playwright = result.entries.find(item => item.id === "playwright-mcp");
  const agno = result.entries.find(item => item.id === "agno");
  assert.ok(sdk.licenceEvidence.includes("mixed MIT/Apache-2.0 transition"));
  assert.ok(sdk.licenceEvidenceUrl.endsWith("/LICENSE"));
  assert.equal(graph.licenceEvidence, "Upstream LICENSE inspected: MIT.");
  assert.equal(playwright.licenceEvidence, "Upstream LICENSE inspected: Apache-2.0.");
  assert.equal(agno.licenceEvidence, "Upstream LICENSE inspected: Apache-2.0.");
  assert.equal(sdk.licenceStatus, "not-yet-verified");
  assert.equal(sdk.securityStatus, "not-audit-certified");
});

test("Tool Atlas finds official MCP SDK and browser MCP candidates", () => {
  assert.ok(getOpenToolCatalog("official MCP TypeScript client").entries.some(item => item.id === "mcp-typescript-sdk"));
  assert.ok(getOpenToolCatalog("Playwright MCP browser automation").entries.some(item => item.id === "playwright-mcp"));
});

test("tool recommendations carry upstream evidence without claiming legal clearance", () => {
  const result = recommendOpenTools("MCP server protocol validation");
  const sdk = result.recommendations.find(item => item.id === "mcp-typescript-sdk");
  assert.ok(sdk);
  assert.ok(sdk.licenceEvidence.includes("mixed MIT/Apache-2.0 transition"));
  assert.equal(sdk.licenceStatus, "not-yet-verified");
  assert.equal(sdk.securityStatus, "not-audit-certified");
});

test("Tool Atlas records MCP spec and runtime compatibility before adoption", () => {
  const result = getOpenToolCatalog();
  const sdk = result.entries.find(item => item.id === "mcp-typescript-sdk");
  const graph = result.entries.find(item => item.id === "langgraph-js");
  const playwright = result.entries.find(item => item.id === "playwright-mcp");
  assert.ok(sdk.versionFit.includes("2025-11-25"));
  assert.ok(sdk.versionFit.includes("2026-07-28"));
  assert.ok(graph.versionFit.includes("Node.js"));
  assert.ok(playwright.versionFit.includes("alpha"));
});
