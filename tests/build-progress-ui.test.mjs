import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("overview shows current evidence-backed build progress without stale deployment claims", () => {
  assert.match(html, /id="build-progress-title">AI Space build progress/);
  assert.match(html, /Agent discovery foundation/);
  assert.match(html, /Team missions and handoffs/);
  assert.match(html, /Project Factory/);
  assert.match(html, /Multi-AI specialist routing/);
  assert.match(html, /Suggested AI launch shortcuts/);
  assert.match(html, /One-tap specialist handoff/);
  assert.match(html, /Project Factory sample preset/);
  assert.match(html, /Provider readiness guide/);
  assert.match(html, /Zero-budget build guide/);
  assert.match(html, /docs\/zero-budget-build\.md/);
  assert.match(html, /MCP connection evidence/);
  assert.match(html, /Cloudflare Worker build/);
  assert.match(html, /Cloudflare Pages and Workers Builds checks on 2 January 2027/);
  assert.match(html, /Real external AI connection/);
  assert.match(html, /First verified Claude mission/);
  assert.match(html, /Start Claude mission test/);
  assert.match(html, /aispace-first-claude-20270102/);
  assert.match(html, /LIVE · VERIFIED/);
  assert.match(html, /Direct HTTP verification and the official MCP SDK interoperability check passed/);
  assert.match(html, /Official competition conformance/);
  assert.match(html, /latest PR preview passed the official Stage 1 check/);
  assert.match(html, /no real Otari request was made/);
  assert.match(html, /No provider is marked connected yet/);
  assert.match(html, /one-prompt live generation check/);
  assert.match(html, /has not yet been run against an owner-connected provider/);
  assert.doesNotMatch(html, /LIVE · STALE DEPLOYMENT/);
  assert.doesNotMatch(html, /mcpAvailable=false/);
});

test("progress board distinguishes preview evidence from production connection", () => {
  assert.match(html, /static-site preview is not a production release/);
  assert.match(html, /No provider is marked connected yet/);
  assert.match(html, /draft PRs are merged/);
  assert.match(html, /pull\/73/);
  assert.match(html, /workflows\/deploy-mcp-gateway.yml/);
  assert.match(html, /workflows\/verify-mcp-gateway.yml/);
});

test("progress board has responsive mobile styling", () => {
  assert.match(css, /\.build-progress-board/);
  assert.match(css, /\.build-progress-grid/);
  assert.match(css, /@media\(max-width:440px\)\{\.build-progress-grid\{grid-template-columns:1fr\}\}/);
});
