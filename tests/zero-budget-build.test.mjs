import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const guide = await readFile(new URL("../docs/zero-budget-build.md", import.meta.url), "utf8");
const ui = await readFile(new URL("../skills/agentify-website/runtime/ui.js", import.meta.url), "utf8");
const inUse = await readFile(new URL("../skills/agentify-website/runtime/in-use-line.js", import.meta.url), "utf8");

test("zero-budget guide distinguishes simulation from real model and agent evidence", () => {
  assert.match(guide, /no external model request/);
  assert.match(guide, /not a generative AI model/);
  assert.match(guide, /LIVE MODEL RESPONSE VERIFIED/);
  assert.match(guide, /TOOL \/ AGENT VERIFIED/);
  assert.match(guide, /must not require paid API calls/);
});

test("mock mode is visibly labelled as a zero-cost simulation, never real AI", () => {
  assert.match(ui, /ZERO-COST DEMO · simulated, no model/);
  assert.match(ui, /deterministic demonstration response, not an AI model/);
  assert.match(inUse, /zero-cost demo simulation, no model\/API call/);
});
