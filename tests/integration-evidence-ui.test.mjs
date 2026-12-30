import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const [html, site, ledger, css] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../site.js", import.meta.url), "utf8"),
  readFile(new URL("../integration-ledger.js", import.meta.url), "utf8"),
  readFile(new URL("../styles.css", import.meta.url), "utf8")
]);

test("assistant workspace contains a compact integration evidence panel", () => {
  assert.match(html, /id="integration-evidence-summary"/);
  assert.match(html, /id="integration-evidence-list"/);
  assert.match(html, /id="integration-evidence-refresh"/);
  assert.match(html, /A recorded success is not an independent audit/);
});

test("chat UI reads the local ledger and renders bounded recent entries", () => {
  assert.match(site, /listIntegrationEvidence, summarizeIntegrationEvidence/);
  assert.match(site, /listIntegrationEvidence\(\{limit:8\}\)/);
  assert.match(site, /entry\.toolName/);
  assert.match(site, /entry\.status\.toUpperCase\(\)/);
});

test("ledger emits a local UI event after a successful storage write", () => {
  assert.match(ledger, /ai-space-integration-evidence/);
  assert.ok(ledger.indexOf("storage.setItem") < ledger.indexOf("globalThis.dispatchEvent"));
});

test("evidence panel has compact responsive styling", () => {
  assert.match(css, /\.integration-evidence-panel/);
  assert.match(css, /@media\(max-width:520px\)\{\.integration-evidence-panel/);
});
