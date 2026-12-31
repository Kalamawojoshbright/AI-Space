import test from "node:test";
import assert from "node:assert/strict";
import { buildMissionTeamPlan, createMissionTeamRoom, prepareSpecialistHandoffPacket, createSpecialistResponseTemplate, parseSpecialistResponseJson, validateSpecialistHandoffResponse, importSpecialistHandoffResponse, reviewImportedSpecialistResponse } from "../mission-orchestrator.js";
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
    assert.ok(handoff.prompt.includes("\nTASK PACKET"),"prompt uses readable line breaks");
    assert.equal(readTeamRoom(created.roomId).tasks[0].status,"pending","preparing a prompt must not start the task");
    assert.throws(()=>prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:first.taskId,role:"builder"}),/different specialist role/);
    assert.throws(()=>prepareSpecialistHandoffPacket({roomId:created.roomId,taskId:"task-not-in-room",role:"researcher"}),/not found/);
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous});
    else delete globalThis.localStorage;
  }
});

test("specialist response parser accepts raw or fully fenced JSON but rejects surrounding prose", () => {
  const payload={protocol:"ai-space-specialist-result/v1",status:"blocked"};
  const raw=JSON.stringify(payload);
  assert.deepEqual(parseSpecialistResponseJson(raw),payload);
  assert.deepEqual(parseSpecialistResponseJson("```json\\n"+raw+"\\n```"),payload);
  assert.throws(()=>parseSpecialistResponseJson("Here is the result: "+raw),/valid JSON/);
  assert.throws(()=>parseSpecialistResponseJson("[]"),/JSON object/);
  assert.throws(()=>parseSpecialistResponseJson(""),/Paste the specialist JSON/);
});

test("response template is bound to the exact task and defaults to blocked", () => {
  const hadStorage=Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous=globalThis.localStorage;
  const values=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))}});
  try {
    const created=createMissionTeamRoom(buildMissionTeamPlan({goal:"Build a safe feature",assignments}));
    const task=created.tasks[0];
    const template=createSpecialistResponseTemplate({roomId:created.roomId,taskId:task.taskId,role:"researcher"});
    assert.deepEqual(template,{protocol:"ai-space-specialist-result/v1",roomId:created.roomId,taskId:task.taskId,role:"researcher",status:"blocked",summary:"Replace this with the factual result or explain the blocker.",files:[],evidence:"Add verifiable evidence, or state what could not be verified."});
    assert.throws(()=>createSpecialistResponseTemplate({roomId:created.roomId,taskId:task.taskId,role:"builder"}),/different specialist role/);
    assert.equal(readTeamRoom(created.roomId).tasks[0].status,"pending","template creation must not update task state");
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous}); else delete globalThis.localStorage;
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


test("validates an external result against the exact room, task and role without trusting its claims", () => {
  const hadStorage = Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous = globalThis.localStorage;
  const values = new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value))
  }});
  try {
    const created = createMissionTeamRoom(buildMissionTeamPlan({goal:"Build a safe feature",assignments}));
    const task = created.tasks[0];
    const response = {
      protocol:"ai-space-specialist-result/v1",
      roomId:created.roomId,
      taskId:task.taskId,
      role:"researcher",
      status:"completed",
      summary:"Collected three useful references.",
      files:[],
      evidence:"Three source URLs were reviewed."
    };
    const checked = validateSpecialistHandoffResponse({roomId:created.roomId,taskId:task.taskId,role:"researcher",response});
    assert.equal(checked.schemaStatus,"valid");
    assert.equal(checked.claimStatus,"unverified");
    assert.equal(checked.boardUpdated,false);
    assert.equal(readTeamRoom(created.roomId).tasks[0].status,"pending");
    assert.throws(()=>validateSpecialistHandoffResponse({roomId:created.roomId,taskId:task.taskId,role:"builder",response}),/does not match/);
    assert.throws(()=>validateSpecialistHandoffResponse({roomId:created.roomId,taskId:"another-task",role:"researcher",response}),/does not match/);
    assert.throws(()=>validateSpecialistHandoffResponse({roomId:created.roomId,taskId:task.taskId,role:"researcher",response:{...response,admin:true}}),/unsupported fields/);
    assert.throws(()=>validateSpecialistHandoffResponse({roomId:created.roomId,taskId:task.taskId,role:"researcher",response:{...response,files:["x".repeat(241)]}}),/Files must be/);
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous});
    else delete globalThis.localStorage;
  }
});

test("site action registry exposes copyable handoff and exact response validation as read-only tools", async () => {
  const { registerActions } = await import("../site-actions.js");
  const actions = [];
  registerActions({register:action=>actions.push(action)});
  const prepare = actions.find(action=>action.name==="prepare_specialist_handoff");
  const validate = actions.find(action=>action.name==="validate_specialist_handoff_response");
  assert.ok(prepare);
  assert.ok(validate);
  assert.equal(prepare.effect,"read");
  assert.equal(validate.effect,"read");
  assert.deepEqual(validate.inputSchema.required,["roomId","taskId","role","response"]);
});


test("imports a specialist reply as blocked and does not unlock dependent work", () => {
  const hadStorage = Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous = globalThis.localStorage;
  const values = new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value))
  }});
  try {
    const created = createMissionTeamRoom(buildMissionTeamPlan({goal:"Build a safe feature",assignments}));
    const first = created.tasks[0], second = created.tasks[1];
    const response = {
      protocol:"ai-space-specialist-result/v1", roomId:created.roomId,
      taskId:first.taskId, role:"researcher", status:"completed",
      summary:"Claims to have reviewed three sources.", files:["research.md"],
      evidence:"Three URLs supplied for manual review."
    };
    const imported = importSpecialistHandoffResponse({roomId:created.roomId,taskId:first.taskId,role:"researcher",response});
    assert.equal(imported.boardUpdated,true);
    assert.equal(imported.taskStatus,"blocked");
    assert.equal(imported.claimStatus,"unverified");
    assert.equal(imported.downstreamHandoffAllowed,false);
    const room=readTeamRoom(created.roomId);
    assert.equal(room.tasks[0].status,"blocked");
    assert.match(room.tasks[0].result,/UNVERIFIED EXTERNAL RESPONSE/);
    assert.equal(updateTeamTask(created.roomId,second.taskId,"running"),false,"dependent task remains locked");
    assert.equal(room.messages.at(-1).kind,"external-response-import");
    assert.throws(()=>importSpecialistHandoffResponse({roomId:created.roomId,taskId:first.taskId,role:"researcher",response:{...response,taskId:"wrong-task"}}),/does not match/);
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous});
    else delete globalThis.localStorage;
  }
});

test("site action registry exposes response import as an explicit write", async () => {
  const { registerActions } = await import("../site-actions.js");
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  const imported=actions.find(action=>action.name==="import_specialist_handoff_response");
  assert.ok(imported);
  assert.equal(imported.effect,"write");
  assert.deepEqual(imported.inputSchema.required,["roomId","taskId","role","response"]);
});


test("operator review is required before an imported result completes and unlocks dependent work", () => {
  const hadStorage=Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous=globalThis.localStorage;
  const values=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))}});
  try {
    const created=createMissionTeamRoom(buildMissionTeamPlan({goal:"Build a safe feature",assignments}));
    const first=created.tasks[0],second=created.tasks[1];
    const response={protocol:"ai-space-specialist-result/v1",roomId:created.roomId,taskId:first.taskId,role:"researcher",status:"completed",summary:"Claims to have completed research.",files:[],evidence:"Source list supplied for review."};
    importSpecialistHandoffResponse({roomId:created.roomId,taskId:first.taskId,role:"researcher",response});
    assert.throws(()=>reviewImportedSpecialistResponse({roomId:created.roomId,taskId:first.taskId,decision:"approve",reviewNotes:"Reviewed evidence."}),/acknowledgement/);
    assert.equal(updateTeamTask(created.roomId,second.taskId,"running"),false);
    const rejected=reviewImportedSpecialistResponse({roomId:created.roomId,taskId:first.taskId,decision:"reject",reviewNotes:"The supplied URLs did not support the summary.",operatorAcknowledged:true});
    assert.equal(rejected.taskStatus,"blocked");
    assert.equal(updateTeamTask(created.roomId,second.taskId,"running"),false);
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous}); else delete globalThis.localStorage;
  }
});

test("approved operator review completes the imported task and unlocks its dependent task", () => {
  const hadStorage=Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  const previous=globalThis.localStorage;
  const values=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))}});
  try {
    const created=createMissionTeamRoom(buildMissionTeamPlan({goal:"Build a safe feature",assignments}));
    const first=created.tasks[0],second=created.tasks[1];
    const response={protocol:"ai-space-specialist-result/v1",roomId:created.roomId,taskId:first.taskId,role:"researcher",status:"completed",summary:"Claims to have completed research.",files:[],evidence:"Source list supplied for review."};
    importSpecialistHandoffResponse({roomId:created.roomId,taskId:first.taskId,role:"researcher",response});
    const reviewed=reviewImportedSpecialistResponse({roomId:created.roomId,taskId:first.taskId,decision:"approve",reviewNotes:"Inspected each source and confirmed it supports the recorded summary.",operatorAcknowledged:true});
    assert.equal(reviewed.taskStatus,"completed");
    assert.equal(reviewed.downstreamHandoffAllowed,true);
    assert.equal(reviewed.reviewerIdentity,"self-attested-unverified");
    assert.equal(readTeamRoom(created.roomId).tasks[0].status,"completed");
    assert.equal(updateTeamTask(created.roomId,second.taskId,"running").status,"running");
  } finally {
    if(hadStorage) Object.defineProperty(globalThis,"localStorage",{configurable:true,value:previous}); else delete globalThis.localStorage;
  }
});

test("site action registry exposes operator review as a write requiring explicit acknowledgement", async () => {
  const {registerActions}=await import("../site-actions.js");
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  const review=actions.find(action=>action.name==="review_imported_specialist_response");
  assert.ok(review);
  assert.equal(review.effect,"write");
  assert.deepEqual(review.inputSchema.required,["roomId","taskId","decision","reviewNotes","operatorAcknowledged"]);
});
