import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const source = readFileSync(new URL("../site.js", import.meta.url), "utf8");
const build = readFileSync(new URL("../scripts/build-site.sh", import.meta.url), "utf8");

test("Project Factory workspace exposes bounded inputs and explicit local actions", () => {
  for (const id of [
    "project-factory-form",
    "project-factory-example",
    "project-factory-idea",
    "project-factory-audience",
    "project-factory-constraints",
    "project-factory-success",
    "project-factory-create-room",
    "project-factory-copy",
    "project-factory-status",
    "project-factory-result"
  ]) assert.ok(html.includes('id="' + id + '"'), "missing UI control: " + id);
  assert.match(html, /No AI provider is contacted/);
  assert.match(html, /Load a sample project/);
  assert.match(source, /Sample project loaded/);
});

test("Project Factory UI validates proposals before creating a local team room", () => {
  assert.match(source, /createProjectBlueprint/);
  assert.match(source, /validateProjectBlueprint\(blueprint\)/);
  assert.match(source, /createMissionTeamRoom\(activeProjectBlueprint\.teamPlan\)/);
  assert.match(source, /No external AI was contacted/);
  assert.match(source, /Suggested AI: /);
  assert.match(source, /not connected/);
  assert.match(source, /suggested AI providers/);
  assert.match(source, /navigator\.clipboard\.writeText/);
});

test("production build checks and ships the Project Factory module and guide", () => {
  assert.match(build, /node --check project-factory\.js/);
  assert.match(build, /project-factory\.js agent-manifest\.json/);
  assert.match(build, /docs\/project-factory\.md/);
});

test("build progress board exposes Project Factory and honest multi-AI status", () => {
  assert.match(html, /<strong>Project Factory<\/strong>/);
  assert.match(html, /<strong>Multi-AI specialist routing<\/strong>/);
  assert.match(html, /One-tap specialist handoff/);
  assert.match(html, /Provider identities and connections remain unverified/);
  assert.match(html, /Project Factory PR/);
  assert.match(html, /Multi-AI routing PR/);
});
