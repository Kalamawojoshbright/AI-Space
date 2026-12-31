import test from "node:test";
import assert from "node:assert/strict";
import { buildMissionTeamPlan, createMissionTeamRoom, prepareSpecialistHandoffPacket } from "../mission-orchestrator.js";
import { readTeamRoom, updateTeamTask } from "../team-store.js";

const assignments = [
  { title:"Research the problem", role:"researcher", provider:"gemini", expectedOutput:"Source-backed findings" },
  { title:"Design the solution", role:"architect", provider:"none", dependsOn:[0], expectedOutput:"Architecture and interfaces" },
  { title:"Implement the feature", role:"builder", provider:"claude", dependsOn:[1], expectedOutput:"Code changes and test notes" },
  { title:"Review and verify", role:"reviewer", provider:"deepseek", dependsOn:[2], expectedOutput:"Findings and validation evidence" }
];

test("creates an ordered specialist plan with explicit unverified provider status", () => {
  const plan = buildMissionTeamPlan({ goal:"Build a safe feature", assignments });
  assert.equal(plan.protocol, "ai-space-team-plan/v1");
  assert.equal(plan.status, "proposal-only");
  assert.equal(plan.executionStarted, false);
  assert.equal(plan.steps.length, 4);
  assert.equal(plan.steps[0].providerConnection, "not-verified");
  assert.equal(plan.steps[0].agentIdentity, "unverified");
  assert.deepEqual(plan.steps[2].dependsOn, ["team-step-2"]);
});

test("rejects forward dependencies and cycles", () => {
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"First", role:"researcher", expectedOutput:"Findings", dependsOn:[1] },
    { title:"Second", role:"builder", expectedOutput:"Code" }
  ]}), /earlier steps/);
});

test("rejects unsupported roles and providers", () => {
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"One", role:"manager", expectedOutput:"Plan" },
    { title:"Two", role:"builder", expectedOutput:"Code" }
  ]}), /Unsupported specialist role/);
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"One", role:"researcher", provider:"random-ai", expectedOutput:"Plan" },
    { title:"Two", role:"builder", expectedOutput:"Code" }
  ]}), /Unsupported provider preset/);
});

test("requires unique titles and bounded assignment count", () => {
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[
    { title:"Same", role:"researcher", expectedOutput:"Findings" },
    { title:"Same", role:"builder", expectedOutput:"Code" }
  ]}), /unique/);
  assert.throws(() => buildMissionTeamPlan({ goal:"Build a safe feature", assignments:[assignments[0]] }), /between 2 and 12/);
});

test("materializes a validated plan as pending tasks with dependency handoff rules", () => {
  const hadStorage = Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous = globalThis.localStorage;
  const values = new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value))
  }});
  try {
    const plan = buildMissionTeamPlan({goal:"Build a safe feature",assignments});
    const result = createMissionTeamRoom(plan);
    assert.equal(result.status,"room-created-tasks-pending");
    assert.equal(result.dispatchStarted,false);
    assert.equal(result.externalProvidersContacted,0);
    assert.equal(result.tasks.length,4);
    const room = readTeamRoom(result.roomId);
    assert.equal(room.tasks.length,4);
    assert.ok(room.tasks.every(task=>task.status==="pending"));
    assert.match(room.tasks[2].description,/Dependencies: team-step-2/);
    assert.match(room.tasks[2].description,/blocks this task from starting until every dependency is completed/);
    assert.equal(room.tasks[2].assignedTo,"builder");
    assert.equal(room.messages[0].kind,"plan-created");
    const firstTask = result.tasks[0].taskId;
    const secondTask = result.tasks[1].taskId;
    assert.equal(updateTeamTask(result.roomId,secondTask,"running"),false,"dependent work must remain blocked");
    assert.equal(updateTeamTask(result.roomId,firstTask,"running").status,"running");
    assert.equal(updateTeamTask(result.roomId,firstTask,"completed","Research findings recorded.").status,"completed");
    assert.equal(updateTeamTask(result.roomId,secondTask,"running").status,"running","dependent work unlocks only after completion");
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous});
    else delete globalThis.localStorage;
  }
});

test("refuses malformed or already-started plans before creating a room", () => {
  assert.throws(()=>createMissionTeamRoom({protocol:"ai-space-team-plan/v1",goal:"Bad",status:"proposal-only",executionStarted:true,steps:[]}),/valid, unstarted/);
});


test("prepares a copyable handoff for the exact assigned task without dispatching it", () => {
  const hadStorage = Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous = globalThis.localStorage;
  const values = new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value))
  }});
  try {
    const plan = buildMissionTeamPlan({goal:"Build a safe feature",assignments});
    const created = createMissionTeamRoom(plan);
    const first = created.tasks[0];
    const handoff = prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:first.taskId,role:"researcher"});
    assert.equal(handoff.status,"handoff-ready");
    assert.equal(handoff.dispatchStarted,false);
    assert.equal(handoff.externalProviderContacted,false);
    assert.equal(handoff.taskId,first.taskId);
    assert.equal(handoff.packet.role,"researcher");
    assert.equal(handoff.packet.identityStatus,"unverified");
    assert.match(handoff.prompt,/AI SPACE — SPECIALIST HANDOFF/);
    assert.match(handoff.prompt,new RegExp(first.taskId));
    assert.ok(handoff.prompt.includes("\\nTASK PACKET"),"prompt uses readable line breaks");
    assert.equal(readTeamRoom(created.roomId).tasks[0].status,"pending","preparing a prompt must not start the task");
    assert.throws(()=>prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:first.taskId,role:"builder"}),/different specialist role/);
    assert.throws(()=>prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:"task-not-in-room",role:"researcher"}),/not found/);
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous});
    else delete globalThis.localStorage;
  }
});

test("handoff export blocks tasks until all exact dependencies are completed", () => {
  const hadStorage = Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous = globalThis.localStorage;
  const values = new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value))
  }});
  try {
    const created = createMissionTeamRoom(buildMissionTeamPlan({goal:"Build a safe feature",assignments}));
    const research = created.tasks[0], design = created.tasks[1];
    assert.throws(()=>prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:design.taskId,role:"architect"}),/dependencies are not all completed/);
    updateTeamTask(created.roomId,research.taskId,"running");
    updateTeamTask(created.roomId,research.taskId,"completed","Reviewed three primary sources.");
    const handoff = prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:design.taskId,role:"architect"});
    assert.equal(handoff.packet.dependencyResults.length,1);
    assert.equal(handoff.packet.dependencyResults[0].result,"Reviewed three primary sources.");
    assert.equal(handoff.packet.expectedOutput,"Architecture and interfaces");
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous});
    else delete globalThis.localStorage;
  }
});
