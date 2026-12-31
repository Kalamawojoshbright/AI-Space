import test from "node:test";
import assert from "node:assert/strict";
import { createTeamRoom, postTeamMessage, readTeamRoom, assignTeamTask, updateTeamTask, submitTeamArtifact, closeTeamRoom, listTeamRooms } from "../team-store.js";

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
