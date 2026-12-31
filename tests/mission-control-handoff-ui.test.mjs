import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const site = readFileSync(new URL("../site.js", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

test("Mission Control renders task-specific manual handoff controls", () => {
  assert.match(site, /prepareSpecialistHandoffPacket/);
  assert.match(site, /validateSpecialistHandoffResponse/);
  assert.match(site, /External AI handoff/);
  assert.match(site, /Prepare and copy prompt/);
  assert.match(site, /Paste the external AI's JSON response/);
  assert.match(site, /Validate response/);
  assert.match(site, /Record unverified result/);
});

test("Mission Control records external results as unverified claims", () => {
  assert.match(site, /Self-reported external result \(unverified\)/);
  assert.match(site, /evidenceStatus/);
  assert.match(site, /Claims are still UNVERIFIED/);
  assert.match(site, /does not connect that AI or grant access to this team room/);
  assert.match(site, /visitor/);
});

test("handoff UI has responsive, readable copy and response fields", () => {
  assert.match(styles, /\.mission-handoff-prompt/);
  assert.match(styles, /\.mission-handoff-response/);
  assert.match(styles, /@media\(max-width:520px\)/);
});
