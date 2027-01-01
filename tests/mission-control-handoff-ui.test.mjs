import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const site = readFileSync(new URL("../site.js", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

test("Mission Control renders task-specific manual handoff controls", () => {
  assert.match(site, /prepareSpecialistHandoffPacket/);
  assert.match(site, /validateSpecialistHandoffResponse/);
  assert.match(site, /Copy prompt \+ open/);
  assert.match(site, /window\.open\(providerLaunch\.url/);
  assert.match(site, /providerWindow\.opener=null/);
  assert.match(site, /providerWindow\\.opener=null/);
  assert.match(site, /createSpecialistResponseTemplate/);
  assert.match(site, /Copy response template/);
  assert.match(site, /Paste the external AI's JSON response/);
  assert.match(site, /Validate response/);
  assert.match(site, /Record unverified result/);
});

test("Mission Control imports external results as blocked claims and requires operator review", () => {
  assert.match(site, /importSpecialistHandoffResponse/);
  assert.match(site, /UNVERIFIED EXTERNAL RESPONSE/);
  assert.match(site, /Operator evidence review/);
  assert.match(site, /reviewImportedSpecialistResponse/);
  assert.match(site, /operatorAcknowledged:true/);
  assert.match(site, /Evidence inspected and reason for decision/);
  assert.match(site, /Reject and keep blocked/);
  assert.match(site, /does not authenticate the reviewer or prove the external claims/);
  assert.match(site, /does not connect that AI or grant access to this team room/);
});
test("handoff UI has responsive, readable copy and response fields", () => {
  assert.match(styles, /\.mission-handoff-prompt/);
  assert.match(styles, /\.mission-handoff-response/);
  assert.match(styles, /@media\(max-width:520px\)/);
});
