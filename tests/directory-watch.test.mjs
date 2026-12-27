import test from "node:test";
import assert from "node:assert/strict";
import {
  parseDirectoryMarkdown,
  compareDirectory,
  analyzeCapabilityCoverage
} from "../scripts/watch-directory.mjs";

const sample = [
  "# Agentic Websites",
  "| URL | Name | Description | DevPost Team | Agent URL |",
  "|---|---|---|---|---|",
  "|https://security.test/|Security Agent|Audits privacy and software vulnerabilities.|Team A|[Link](https://security.test/security.network.json)|",
  "|https://learn.test/|Learning Agent|Tutors students and teaches science.|Team B|[Link](https://learn.test/learning.network.json)|"
].join("\n");

test("directory watch parses the official contributed-agent table", () => {
  const entries = parseDirectoryMarkdown(sample);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].name, "Security Agent");
  assert.equal(entries[1].networkUrl, "https://learn.test/learning.network.json");
});

test("directory watch detects additions, removals and description changes", () => {
  const previous = {
    entries: [
      {siteUrl:"https://security.test/",name:"Security Agent",description:"Audits software.",team:"Team A",networkUrl:"https://security.test/old.network.json"},
      {siteUrl:"https://gone.test/",name:"Gone Agent",description:"Old.",team:"Team X",networkUrl:"https://gone.test/gone"}
    ]
  };
  const current = [
    {siteUrl:"https://security.test/",name:"Security Agent",description:"Audits privacy and software vulnerabilities.",team:"Team A",networkUrl:"https://security.test/security.network.json"},
    {siteUrl:"https://learn.test/",name:"Learning Agent",description:"Tutors students.",team:"Team B",networkUrl:"https://learn.test/learning.network.json"}
  ];
  const changes = compareDirectory(previous,current);
  assert.equal(changes.baselineAvailable,true);
  assert.equal(changes.added[0].name,"Learning Agent");
  assert.equal(changes.removed[0].name,"Gone Agent");
  assert.deepEqual(changes.updated[0].fieldsChanged,["description","networkUrl"]);
});

test("capability coverage counts publisher descriptions without claiming demand", () => {
  const entries = parseDirectoryMarkdown(sample);
  const coverage = analyzeCapabilityCoverage(entries);
  assert.equal(coverage.find(item => item.category === "security").agentCount,1);
  assert.equal(coverage.find(item => item.category === "education").agentCount,1);
  assert.equal(coverage.some(item => item.category === "agriculture"),true);
});
