import test from "node:test";
import assert from "node:assert/strict";
import { createTeamRoom, postTeamMessage, readTeamRoom, assignTeamTask, updateTeamTask, submitTeamArtifact, closeTeamRoom, listTeamRooms, recordTeamSpecialistCall } from "../team-store.js";

class MemoryStorage {
  constructor(){this.values=new Map();}
  getItem(key){return this.values.has(key)?this.values.get(key):null;}
  setItem(key,value){this.values.set(key,String(value));}
}
let originalStorage, hadStorage;
test.beforeEach(()=>{
  hadStorage=Object.prototype.hasOwnProperty.call(globalThis,"localStorage");
  originalStorage=globalThis.localStorage;
  Object.defineProperty(globalThis,"localStorage",{value:new MemoryStorage(),writable:true,configurable:true});
});
test.afterEach(()=>{
  if(hadStorage) Object.defineProperty(globalThis,"localStorage",{value:originalStorage,writable:true,configurable:true});
  else delete globalThis.localStorage;
});

test("agents share a room, exchange messages, assign tasks and submit evidence",()=>{
  const room=createTeamRoom("Build a reliable team collaboration engine");
  assert.ok(room.id);
  const message=postTeamMessage(room.id,"architect","design","Use a shared room with bounded tasks and evidence.");
  assert.equal(message.agent,"architect");
  assert.equal(message.attribution,"self-reported-role");
  const task=assignTeamTask(room.id,"Implement shared board","Add persistence and safe message bounds.","builder");
  assert.equal(task.status,"pending");
  assert.equal(updateTeamTask(room.id,task.id,"running").status,"running");
  assert.equal(updateTeamTask(room.id,task.id,"completed","Added bounded local room storage.").status,"completed");
  const artifact=submitTeamArtifact(room.id,"builder","Shared team storage implemented.",["team-store.js"],"Commit abc123");
  assert.equal(artifact.files[0],"team-store.js");
  assert.equal(artifact.attribution,"self-reported-role");
  assert.equal(artifact.evidenceStatus,"unverified");
  const state=readTeamRoom(room.id);
  assert.equal(state.messages.length,1);
  assert.equal(state.messages[0].attribution,"self-reported-role");
  assert.equal(state.tasks[0].status,"completed");
  assert.equal(state.artifacts.length,1);
  assert.equal(state.artifacts[0].evidenceStatus,"unverified");
  assert.equal(listTeamRooms()[0].messageCount,1);
});

test("team room rejects unknown roles, empty messages and invalid transitions",()=>{
  const room=createTeamRoom("Review a change");
  assert.equal(postTeamMessage(room.id,"impostor","message","I am fake"),false);
  assert.equal(postTeamMessage(room.id,"reviewer","message"," "),false);
  const task=assignTeamTask(room.id,"Review patch","","reviewer");
  assert.equal(updateTeamTask(room.id,task.id,"completed","Skipped running"),false);
  assert.equal(updateTeamTask(room.id,task.id,"running").status,"running");
  assert.equal(updateTeamTask(room.id,task.id,"running"),false);
});

test("closed rooms reject new messages and assignments",()=>{
  const room=createTeamRoom("Build a feature");
  assert.equal(closeTeamRoom(room.id,"completed").status,"completed");
  assert.equal(postTeamMessage(room.id,"coordinator","status","Done"),false);
  assert.equal(assignTeamTask(room.id,"Late task","","tester"),false);
});

test("team room bounds retained messages and validates role data",()=>{
  const room=createTeamRoom("Bounded room");
  for(let i=0;i<100;i++) assert.ok(postTeamMessage(room.id,"builder","update","Update "+i));
  assert.equal(postTeamMessage(room.id,"builder","update","Overflow"),false);
  const state=readTeamRoom(room.id);
  assert.equal(state.messages.length,100);
  assert.equal(state.messages[0].text,"Update 0");
});

test("dependent tasks cannot run before prerequisites complete with a recorded result",()=>{
  const room=createTeamRoom("Enforce evidence-backed handoffs");
  const first=assignTeamTask(room.id,"Research","Find sources","researcher");
  const second=assignTeamTask(room.id,"Design","Use research","architect",[first.id]);
  assert.equal(updateTeamTask(room.id,second.id,"running"),false);
  assert.equal(updateTeamTask(room.id,first.id,"running").status,"running");
  assert.equal(updateTeamTask(room.id,first.id,"completed",""),false,"completion needs a recorded output");
  assert.equal(updateTeamTask(room.id,first.id,"completed","Findings: three sources reviewed.").status,"completed");
  assert.equal(updateTeamTask(room.id,second.id,"running").status,"running");
});

test("records bounded coordinator-reported specialist calls only for the assigned role",()=>{
  const room=createTeamRoom("Run a specialist task");
  const task=assignTeamTask(room.id,"Design the workflow","Produce a testable architecture.","architect");
  assert.equal(recordTeamSpecialistCall(room.id,task.id,"ai_space_architect","returned","Premature call"),false,
    "a pending task cannot claim a specialist call");
  assert.equal(updateTeamTask(room.id,task.id,"running").status,"running");
  assert.equal(recordTeamSpecialistCall(room.id,task.id,"ai_space_builder","returned","Wrong role"),false,
    "specialist tool must match the assigned role");
  assert.equal(recordTeamSpecialistCall(room.id,task.id,"ai_space_architect","invented","Bad status"),false);
  const call=recordTeamSpecialistCall(room.id,task.id,"ai_space_architect","returned","Returned a design proposal.");
  assert.equal(call.specialistTool,"ai_space_architect");
  assert.equal(call.outcome,"returned");
  assert.equal(call.attribution,"coordinator-reported");
  assert.equal(call.identityStatus,"unverified");
  assert.equal(call.evidenceStatus,"unverified");
  assert.equal(readTeamRoom(room.id).tasks[0].specialistCalls.length,1);
  assert.equal(listTeamRooms()[0].specialistCallCount,1);
});

test("records a coordinator-reported runtime error even when dispatch never starts the task",()=>{
  const room=createTeamRoom("Handle a failed specialist invocation");
  const task=assignTeamTask(room.id,"Review design","","reviewer");
  const call=recordTeamSpecialistCall(room.id,task.id,"ai_space_reviewer","runtime-error","Runtime returned an invocation error.");
  assert.equal(call.outcome,"runtime-error");
  assert.equal(readTeamRoom(room.id).tasks[0].status,"pending");
});

test("caps specialist call history and rejects calls for closed rooms",()=>{
  const room=createTeamRoom("Bound specialist history");
  const task=assignTeamTask(room.id,"Research sources","","researcher");
  updateTeamTask(room.id,task.id,"running");
  for(let i=0;i<5;i++) assert.ok(recordTeamSpecialistCall(room.id,task.id,"ai_space_researcher","returned","Attempt "+i));
  assert.equal(recordTeamSpecialistCall(room.id,task.id,"ai_space_researcher","returned","Overflow"),false);
  assert.equal(readTeamRoom(room.id).tasks[0].specialistCalls.length,5);
  assert.equal(closeTeamRoom(room.id,"blocked").status,"blocked");
  assert.equal(recordTeamSpecialistCall(room.id,task.id,"ai_space_researcher","returned","Closed"),false);
});
