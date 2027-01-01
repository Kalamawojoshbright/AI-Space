import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("overview shows an honest build progress board with completed and blocked work", () => {
  assert.match(html, /id="build-progress-title">AI Space build progress/);
  assert.match(html, /Agent discovery foundation/);
  assert.match(html, /Team missions and handoffs/);
  assert.match(html, /Provider readiness guide/);
  assert.match(html, /MCP connection evidence/);
  assert.match(html, /Cloudflare Worker build/);
  assert.match(html, /Real external AI connection/);
  assert.match(html, /Remote MCP gateway/);
  assert.match(html, /LIVE · STALE DEPLOYMENT/);
  assert.match(html, /mcpAvailable=false/);
  assert.match(html, /Official competition conformance/);
  assert.match(html, /Stage 1 conformance passed across 28 checks/);
  assert.match(html, /Download Stage 1 conformance report/);
});

test("progress board distinguishes preview evidence from production connection", () => {
  assert.match(html, /Pages preview builds/);
  assert.match(html, /No provider is marked connected yet/);
  assert.match(html, /draft PRs are merged/);
  assert.match(html, /pull\/60/);
  assert.match(html, /pull\/59/);
});

test("progress board has responsive mobile styling", () => {
  assert.match(css, /\.build-progress-board/);
  assert.match(css, /\.build-progress-grid/);
  assert.match(css, /@media\(max-width:440px\)\{\.build-progress-grid\{grid-template-columns:1fr\}\}/);
});
