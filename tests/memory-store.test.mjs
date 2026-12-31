import test from "node:test";
import assert from "node:assert/strict";
import {
  readMemory,
  getMemorySummary,
  rememberTaskMatch,
  rememberPartnerCall,
  rememberToolCall,
  setMemoryPreference,
  clearMemory,
  rememberLesson,
  deleteLesson,
  createMission,
  updateMissionStatus,
  deleteMission,
  addMissionStep,
  updateMissionStep,
  deleteMissionStep,
  createMissionRun,
  approveMissionRunStep,
  updateMissionRunStep,
  updateMissionRunStatus,
  listMissionRuns
} from "../memory-store.js";

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

let originalStorage;
let hadStorage;
test.beforeEach(() => {
  hadStorage = Object.prototype.hasOwnProperty.call(globalThis, "localStorage");
  originalStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    value: new MemoryStorage(), writable: true, configurable: true
  });
});
test.afterEach(() => {
  if (hadStorage) {
    Object.defineProperty(globalThis, "localStorage", {
      value: originalStorage, writable: true, configurable: true
    });
  } else {
    delete globalThis.localStorage;
  }
});

test("memory starts with user-controllable local retention preferences", () => {
  const memory = readMemory();
  assert.equal(memory.version, 3);
  assert.equal(memory.preferences.rememberTaskHistory, true);
  assert.equal(memory.preferences.rememberPartnerCalls, true);
  assert.equal(getMemorySummary().taskMatches, 0);
});

test("task memory stores bounded candidate evidence and respects opt-out", () => {
  const result = {
    source: "live directory",
    candidates: [{
      name: "Example Agent",
      siteUrl: "https://example.test/",
      networkUrl: "https://example.test/example",
      matchedTerms: ["security", "review ↔ audit"],
      matchEvidence: [{queryTerm:"review",matchedTerm:"audit",matchType:"capability synonym",field:"description"}]
    }]
  };
  assert.equal(rememberTaskMatch("Review this agent for security", result), true);
  let memory = readMemory();
  assert.equal(memory.taskMatches.length, 1);
  assert.equal(memory.taskMatches[0].candidates[0].matchEvidence[0].matchType, "capability synonym");
  assert.equal(setMemoryPreference("rememberTaskHistory", false), true);
  assert.equal(rememberTaskMatch("This should not be retained", result), false);
  memory = readMemory();
  assert.equal(memory.taskMatches.length, 1);
});

test("partner memory stores only outcome metadata, never request or response content", () => {
  const trace = {
    kind: "remote_call",
    phase: "end",
    peerOrigin: "montbaga.github.io",
    brand: "Agent Customs",
    network: "agent_customs",
    status: "ok",
    durationMs: 845,
    wall: 1798400000000,
    requestPayload: {user_message:{text:"private message"}},
    responsePreview: "private response"
  };
  assert.equal(rememberPartnerCall(trace), true);
  const memory = readMemory();
  assert.equal(memory.partnerCalls.length, 1);
  assert.equal(memory.partnerCalls[0].peerOrigin, "https://montbaga.github.io");
  assert.equal(memory.partnerCalls[0].status, "success");
  assert.equal(memory.partnerCalls[0].durationMs, 845);
  assert.equal(JSON.stringify(memory).includes("private message"), false);
  assert.equal(JSON.stringify(memory).includes("private response"), false);
});

test("tool memory records only bounded metadata and respects the user preference", () => {
  assert.equal(readMemory().preferences.rememberToolCalls,true);
  assert.equal(rememberToolCall({
    category:"mcp",toolName:"search_docs",peerOrigin:"https://tools.example",
    status:"ok",durationMs:420,arguments:{apiKey:"secret"},result:"private result"
  }),true);
  const memory=readMemory();
  assert.equal(memory.toolCalls.length,1);
  assert.equal(memory.toolCalls[0].peerOrigin,"https://tools.example");
  assert.equal(memory.toolCalls[0].toolName,"search_docs");
  assert.equal(JSON.stringify(memory).includes("secret"),false);
  assert.equal(JSON.stringify(memory).includes("private result"),false);
  assert.equal(setMemoryPreference("rememberToolCalls",false),true);
  assert.equal(rememberToolCall({category:"browser",toolName:"read_page"}),false);
  assert.equal(readMemory().toolCalls.length,1);
  const summary=getMemorySummary();
  assert.equal(summary.toolCalls,1);
  assert.equal(summary.toolStats[0].toolName,"search_docs");
});

test("memory history is bounded and can be cleared", () => {
  for (let i = 0; i < 25; i++) rememberTaskMatch("task " + i, {candidates:[]});
  for (let i = 0; i < 60; i++) rememberPartnerCall({
    peerOrigin:"https://partner" + (i % 2) + ".test",
    network:"network",
    status:i % 3 === 0 ? "error" : "ok",
    durationMs:100
  });
  const summary = getMemorySummary();
  assert.equal(summary.taskMatches, 20);
  assert.equal(summary.partnerCalls, 50);
  assert.equal(summary.uniquePartners, 2);
  assert.equal(clearMemory(), true);
  assert.equal(getMemorySummary().taskMatches, 0);
  assert.equal(getMemorySummary().partnerCalls, 0);
});


test("assistant task-discovery action writes to the same local task memory", async () => {
  const originalFetch = globalThis.fetch;
  const markdown = [
    "| URL | Name | Description | DevPost Team | Agent URL |",
    "|---|---|---|---|---|",
    "|https://security.test/|Security Desk|Audits software vulnerabilities.|Team S|[Link](https://security.test/security.network.json)|"
  ].join("\n");
  globalThis.fetch = async () => new Response(markdown, {status:200});
  try {
    const { registerActions } = await import("../site-actions.js");
    const registered = [];
    registerActions({register: action => registered.push(action)});
    const action = registered.find(item => item.name === "recommend_agents_for_task");
    await action.execute({task:"find security agents"});
    assert.equal(readMemory().taskMatches.length, 1);
    assert.equal(readMemory().taskMatches[0].task, "find security agents");
    assert.equal(readMemory().toolCalls.length, 1);
    assert.equal(readMemory().toolCalls[0].toolName, "recommend_agents_for_task");
    assert.equal(readMemory().toolCalls[0].category, "discovery");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("learning summary aggregates observed partner outcomes and recurring task matches", () => {
  const candidate = {
    name:"Example Agent",
    siteUrl:"https://example.test/",
    matchedTerms:["security","audit"]
  };
  rememberTaskMatch("security review network", {candidates:[candidate]});
  rememberTaskMatch("audit network", {candidates:[candidate]});
  rememberPartnerCall({peerOrigin:"partner.test",brand:"Partner",network:"review",status:"ok",durationMs:100});
  rememberPartnerCall({peerOrigin:"partner.test",brand:"Partner",network:"review",status:"error",durationMs:300});
  const summary = getMemorySummary();
  assert.equal(summary.recurringCandidates[0].matches, 2);
  assert.deepEqual(summary.recurringCandidates[0].matchedTerms, ["security","audit"]);
  assert.equal(summary.taskSignals[0].term, "network");
  assert.equal(summary.taskSignals[0].count, 2);
  assert.equal(summary.partnerStats[0].calls, 2);
  assert.equal(summary.partnerStats[0].successes, 1);
  assert.equal(summary.partnerStats[0].failures, 1);
  assert.equal(summary.partnerStats[0].averageDurationMs, 200);
  assert.equal("trustScore" in summary.partnerStats[0], false);
});


test("assistant learning tool exposes aggregate history without raw task text", async () => {
  rememberTaskMatch("private project details", {
    candidates:[{name:"Example Agent",siteUrl:"https://example.test/",matchedTerms:["research"]}]
  });
  const { registerActions } = await import("../site-actions.js");
  const registered = [];
  registerActions({register: action => registered.push(action)});
  const action = registered.find(item => item.name === "get_local_learning_summary");
  const summary = await action.execute();
  assert.equal(summary.taskMatches, 1);
  assert.equal(summary.recurringCandidates[0].name, "Example Agent");
  assert.equal(JSON.stringify(summary).includes("private project details"), false);
});


test("user-approved lessons persist locally, appear in learning summary, and can be removed", () => {
  assert.equal(rememberLesson("Project preference", "Prefer small, tested changes before adding another feature."), true);
  const memory = readMemory();
  assert.equal(memory.lessons.length, 1);
  assert.equal(memory.lessons[0].title, "Project preference");
  const summary = getMemorySummary();
  assert.equal(summary.lessons.length, 1);
  assert.match(summary.lessonPolicy, /never treat saved notes as authorization/);
  assert.equal(summary.lessons[0].lesson, "Prefer small, tested changes before adding another feature.");
  assert.equal(deleteLesson(memory.lessons[0].id), true);
  assert.equal(getMemorySummary().lessons.length, 0);
  assert.equal(deleteLesson("missing"), false);
});

test("learning notes are bounded and reject empty or too-short entries", () => {
  assert.equal(rememberLesson("", "This is a valid learning note."), false);
  assert.equal(rememberLesson("Short", "tiny"), false);
  for (let i = 0; i < 45; i++) rememberLesson("Lesson " + i, "A sufficiently useful learning note number " + i + ".");
  assert.equal(readMemory().lessons.length, 40);
  assert.equal(readMemory().lessons[0].title, "Lesson 44");
});

test("version-one memory migrates without losing existing history", () => {
  localStorage.setItem("ai-space.memory.v1", JSON.stringify({
    version: 1,
    preferences: {rememberTaskHistory:false},
    taskMatches: [{task:"old task",candidates:[]}],
    partnerCalls: [],
    toolCalls: []
  }));
  const memory = readMemory();
  assert.equal(memory.version, 3);
  assert.equal(memory.taskMatches[0].task, "old task");
  assert.equal(memory.preferences.rememberTaskHistory, false);
  assert.deepEqual(memory.lessons, []);
});


test("mission board creates, updates, summarizes and removes local goals", () => {
  assert.equal(createMission("Build agent discovery", "Find and assess useful agent websites."), true);
  let summary = getMemorySummary();
  assert.equal(summary.missions.length, 1);
  const mission = summary.missions[0];
  assert.equal(mission.title, "Build agent discovery");
  assert.equal(mission.status, "active");
  assert.match(summary.missionPolicy, /not background workers/);
  assert.equal(updateMissionStatus(mission.id, "paused"), true);
  assert.equal(getMemorySummary().missions[0].status, "paused");
  assert.equal(updateMissionStatus(mission.id, "done"), true);
  assert.equal(getMemorySummary().missions[0].status, "done");
  assert.equal(updateMissionStatus(mission.id, "unknown"), false);
  assert.equal(deleteMission(mission.id), true);
  assert.equal(getMemorySummary().missions.length, 0);
  assert.equal(deleteMission(mission.id), false);
});

test("mission board rejects empty titles and enforces its storage limit", () => {
  assert.equal(createMission("  "), false);
  for (let i = 0; i < 31; i++) createMission("Mission " + i);
  assert.equal(getMemorySummary().missions.length, 30);
  assert.equal(createMission("One too many"), false);
});


test("mission checklists add, complete and remove bounded steps without auto-completing the mission", () => {
  assert.equal(createMission("Ship a research tool"), true);
  const mission = getMemorySummary().missions[0];
  assert.equal(addMissionStep(mission.id, "Inspect the current APIs"), true);
  assert.equal(addMissionStep(mission.id, "Write adapter tests"), true);
  let current = getMemorySummary().missions[0];
  assert.equal(current.steps.length, 2);
  assert.equal(current.steps[0].done, false);
  assert.equal(updateMissionStep(mission.id, current.steps[0].id, true), true);
  current = getMemorySummary().missions[0];
  assert.equal(current.steps[0].done, true);
  assert.equal(current.status, "active");
  assert.equal(deleteMissionStep(mission.id, current.steps[1].id), true);
  assert.equal(getMemorySummary().missions[0].steps.length, 1);
  assert.equal(deleteMissionStep(mission.id, "missing"), false);
  for (let i = 0; i < 20; i++) addMissionStep(mission.id, "Step " + i);
  assert.equal(getMemorySummary().missions[0].steps.length, 20);
  assert.equal(addMissionStep(mission.id, "Overflow"), false);
});


test("mission run creates a bounded local execution ledger without claiming background work", () => {
  assert.equal(createMission("Build a useful research agent"), true);
  const mission = getMemorySummary().missions[0];
  assert.equal(createMissionRun(mission.id, ["Search primary sources", "Compare evidence"]), true);
  const [run] = listMissionRuns(mission.id);
  assert.equal(run.status, "queued");
  assert.equal(run.steps.length, 2);
  assert.equal(run.steps[0].status, "pending");
  assert.equal(run.steps[0].attempts, 0);
  assert.match(getMemorySummary().missionPolicy, /not background workers/);
});

test("mission run requires tool result and evidence before completing a step", () => {
  createMission("Build a verified feature");
  const mission = getMemorySummary().missions[0];
  createMissionRun(mission.id, ["Run the regression suite", "Inspect the preview"]);
  const run = listMissionRuns(mission.id)[0];
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "completed", {
    toolName:"github_actions", resultSummary:"All regression tests passed."
  }), false);
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "running"), true);
  assert.equal(listMissionRuns(mission.id)[0].steps[0].attempts, 1);
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "completed", {
    toolName:"github_actions",
    resultSummary:"All 12 regression tests passed.",
    evidence:"Workflow run #123 completed successfully; 12 passed, 0 failed."
  }), true);
  const updated = listMissionRuns(mission.id)[0];
  assert.equal(updated.status, "running");
  assert.equal(updated.steps[0].status, "completed");
  assert.equal(updated.steps[0].toolName, "github_actions");
});

test("mission run records blocked and failed steps and permits explicit retries", () => {
  createMission("Research a topic");
  const mission = getMemorySummary().missions[0];
  createMissionRun(mission.id, ["Search official documentation"]);
  const run = listMissionRuns(mission.id)[0];
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "running"), true);
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "blocked", {
    failureReason:"Browser permission is not granted."
  }), true);
  assert.equal(listMissionRuns(mission.id)[0].status, "blocked");
  assert.equal(updateMissionRunStatus(run.id, "running"), false);
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "running"), true);
  assert.equal(listMissionRuns(mission.id)[0].steps[0].attempts, 2);
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "running"), false);
  assert.equal(updateMissionRunStep(run.id, run.steps[0].id, "failed", {
    failureReason:"The requested source returned an error."
  }), true);
  assert.equal(listMissionRuns(mission.id)[0].status, "failed");
});

test("mission run completes only after every step has evidence and can be cancelled", () => {
  createMission("Complete a small task");
  const mission = getMemorySummary().missions[0];
  createMissionRun(mission.id, ["Read source", "Verify result"]);
  let run = listMissionRuns(mission.id)[0];
  assert.equal(updateMissionRunStatus(run.id, "running"), true);
  for (const step of run.steps) {
    assert.equal(updateMissionRunStep(run.id, step.id, "running"), true);
    assert.equal(updateMissionRunStep(run.id, step.id, "completed", {
      toolName:"browser_read_page",
      resultSummary:"Read the requested public documentation.",
      evidence:"Tool returned the page title and relevant section text."
    }), true);
    run = listMissionRuns(mission.id)[0];
  }
  assert.equal(run.status, "completed");
  assert.ok(run.completedAt);
  assert.equal(updateMissionRunStatus(run.id, "cancelled"), false);
  createMissionRun(mission.id, ["Another attempt"]);
  const queued = listMissionRuns(mission.id)[0];
  assert.equal(updateMissionRunStatus(queued.id, "cancelled"), true);
  assert.equal(listMissionRuns(mission.id)[0].status, "cancelled");
});

test("mission run limits reject empty plans and cap stored runs", () => {
  createMission("Bounded run history");
  const mission = getMemorySummary().missions[0];
  assert.equal(createMissionRun(mission.id, []), false);
  for (let i=0;i<20;i++) assert.equal(createMissionRun(mission.id, ["Step "+i]), true);
  assert.equal(createMissionRun(mission.id, ["Overflow"]), false);
  assert.equal(listMissionRuns(mission.id).length, 20);
});


test("assistant mission runner actions create plans and record actual tool evidence", async () => {
  const { registerActions } = await import("../site-actions.js");
  const registered = [];
  registerActions({register: action => registered.push(action)});
  const byName = new Map(registered.map(action => [action.name, action]));
  assert.equal((await byName.get("create_mission").execute({title:"Build a research workflow"})).saved, true);
  const mission = getMemorySummary().missions[0];
  assert.equal((await byName.get("create_mission_run").execute({
    missionId:mission.id,steps:["Read official docs"]
  })).created, true);
  let run = (await byName.get("list_mission_runs").execute({missionId:mission.id})).runs[0];
  assert.equal(run.status, "queued");
  assert.equal((await byName.get("update_mission_run_status").execute({runId:run.id,status:"running"})).updated, true);
  run = (await byName.get("list_mission_runs").execute({missionId:mission.id})).runs[0];
  assert.equal((await byName.get("update_mission_run_step").execute({
    runId:run.id,stepId:run.steps[0].id,status:"running"
  })).updated, true);
  assert.equal((await byName.get("update_mission_run_step").execute({
    runId:run.id,stepId:run.steps[0].id,status:"completed",
    toolName:"browser_read_page",
    resultSummary:"Official docs page was read successfully.",
    evidence:"Tool result included the requested API section and source title."
  })).updated, true);
  run = (await byName.get("list_mission_runs").execute({missionId:mission.id})).runs[0];
  assert.equal(run.status, "completed");
  assert.equal(run.steps[0].toolName, "browser_read_page");
});


test("mission completion is blocked by unfinished checklist steps or active runs", () => {
  createMission("Complete only verified work");
  const mission = getMemorySummary().missions[0];
  addMissionStep(mission.id, "Verify the output");
  assert.equal(updateMissionStatus(mission.id, "done"), false);
  let current = getMemorySummary().missions[0];
  updateMissionStep(mission.id, current.steps[0].id, true);
  assert.equal(createMissionRun(mission.id, ["Run a final check"]), true);
  const run = listMissionRuns(mission.id)[0];
  assert.equal(getMemorySummary().missions[0].hasOpenRun, true);
  assert.equal(updateMissionStatus(mission.id, "done"), false);
  assert.equal(updateMissionRunStatus(run.id, "cancelled"), true);
  assert.equal(getMemorySummary().missions[0].hasOpenRun, false);
  assert.equal(updateMissionStatus(mission.id, "done"), true);
});

test("deleting a mission also deletes its local execution runs", () => {
  createMission("Remove old work");
  const mission = getMemorySummary().missions[0];
  createMissionRun(mission.id, ["Inspect the result"]);
  assert.equal(listMissionRuns(mission.id).length, 1);
  assert.equal(deleteMission(mission.id), true);
  assert.equal(listMissionRuns(mission.id).length, 0);
});

test("preflighted mission run stores exact tools, risk classes and approval requirements", async () => {
  createMission("Build a verified feature");
  const mission = getMemorySummary().missions[0];
  const {registerActions}=await import("../site-actions.js");
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  const action=actions.find(item=>item.name==="create_preflighted_mission_run");
  assert.ok(action);
  const result=await action.execute({missionId:mission.id,steps:[
    {title:"Read saved mission history",toolName:"list_missions"},
    {title:"Commit the reviewed implementation",toolName:"github_commit_files"}
  ]});
  assert.equal(result.created,true);
  assert.equal(result.preflight.status,"approval-required");
  const run=listMissionRuns(mission.id)[0];
  assert.equal(run.planProtocol,"ai-space-mission-preflight/v1");
  assert.equal(run.steps[0].plannedToolName,"list_missions");
  assert.equal(run.steps[0].plannedRisk,"local-read");
  assert.equal(run.steps[0].approval,"not-required");
  assert.equal(run.steps[1].plannedToolName,"github_commit_files");
  assert.equal(run.steps[1].plannedRisk,"irreversible");
  assert.equal(run.steps[1].approval,"human-approval-required");
  assert.equal(run.status,"queued");
  assert.equal(run.steps.every(step=>step.status==="pending"),true);
});

test("preflighted mission run refuses unknown tools without saving a run", async () => {
  createMission("Do not run unknown tools");
  const mission=getMemorySummary().missions[0];
  const {registerActions}=await import("../site-actions.js");
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  const action=actions.find(item=>item.name==="create_preflighted_mission_run");
  const result=await action.execute({missionId:mission.id,steps:[
    {title:"Run an unknown action",toolName:"unknown_execute"}
  ]});
  assert.equal(result.created,false);
  assert.equal(result.preflight.status,"blocked-unknown-tools");
  assert.equal(listMissionRuns(mission.id).length,0);
});

test("mission run storage validates preflight metadata instead of trusting arbitrary labels", () => {
  createMission("Validate plan metadata");
  const mission=getMemorySummary().missions[0];
  assert.equal(createMissionRun(mission.id,[{
    title:"Unsafe label",toolName:"github_commit_files",risk:"local-read",approval:"not-required"
  }]),false);
  assert.equal(createMissionRun(mission.id,[{
    title:"Unknown tool",toolName:"unknown_execute",risk:"unknown",approval:"blocked-unrecognized-tool"
  }]),false);
});

test("Mission Control visibly distinguishes planned tool risk from actual execution evidence", async () => {
  const fs=await import("node:fs/promises");
  const ui=await fs.readFile(new URL("../site.js",import.meta.url),"utf8");
  assert.match(ui,/runStep\.plannedToolName/);
  assert.match(ui,/runStep\.plannedRisk/);
  assert.match(ui,/runStep\.approval/);
  assert.match(ui,/Tool: " \+ runStep\.toolName/);
});

test("completed preflighted steps must report the exact planned tool", () => {
  createMission("Enforce planned tool identity");
  const mission=getMemorySummary().missions[0];
  assert.equal(createMissionRun(mission.id,[{
    title:"Read saved missions",toolName:"list_missions",risk:"local-read",approval:"not-required"
  }]),true);
  const run=listMissionRuns(mission.id)[0];
  const step=run.steps[0];
  assert.equal(updateMissionRunStep(run.id,step.id,"running"),true);
  assert.equal(updateMissionRunStep(run.id,step.id,"completed",{
    toolName:"github_list_repositories",
    resultSummary:"Read the repository list successfully.",
    evidence:"The tool returned the accessible repository names."
  }),false);
  assert.equal(updateMissionRunStep(run.id,step.id,"completed",{
    toolName:"list_missions",
    resultSummary:"Read the saved mission list successfully.",
    evidence:"The local mission list tool returned the saved mission records."
  }),true);
});

test("external mission steps cannot start until the visitor approves them in Mission Control", () => {
  createMission("Gate external actions");
  const mission=getMemorySummary().missions[0];
  assert.equal(createMissionRun(mission.id,[{
    title:"Commit the approved change",toolName:"github_commit_files",risk:"irreversible",approval:"human-approval-required"
  }]),true);
  const run=listMissionRuns(mission.id)[0];
  const step=run.steps[0];
  assert.equal(step.approvalStatus,"pending");
  assert.equal(updateMissionRunStep(run.id,step.id,"running"),false);
  assert.equal(approveMissionRunStep(run.id,step.id),true);
  assert.equal(listMissionRuns(mission.id)[0].steps[0].approvalStatus,"approved");
  assert.ok(listMissionRuns(mission.id)[0].steps[0].approvalAt);
  assert.equal(updateMissionRunStep(run.id,step.id,"running"),true);
  assert.equal(approveMissionRunStep(run.id,step.id),false);
});

test("local-read mission steps do not require an extra approval checkpoint", () => {
  createMission("Read-only plan");
  const mission=getMemorySummary().missions[0];
  assert.equal(createMissionRun(mission.id,[{
    title:"List saved missions",toolName:"list_missions",risk:"local-read",approval:"not-required"
  }]),true);
  const run=listMissionRuns(mission.id)[0];
  assert.equal(run.steps[0].approvalStatus,"not-required");
  assert.equal(updateMissionRunStep(run.id,run.steps[0].id,"running"),true);
});

test("approval checkpoint UI explains that runtime permissions still apply", async () => {
  const fs=await import("node:fs/promises");
  const ui=await fs.readFile(new URL("../site.js",import.meta.url),"utf8");
  assert.match(ui,/Approve planned action/);
  assert.match(ui,/runtime permission checks still apply/);
  assert.match(ui,/approveMissionRunStep\(run\.id, runStep\.id\)/);
});
