import test from "node:test";
import assert from "node:assert/strict";
import { createTeamRoom, postTeamMessage, readTeamRoom, assignTeamTask, updateTeamTask, submitTeamArtifact, closeTeamRoom, listTeamRooms, exportTeamBackup, importTeamBackup } from "../team-store.js";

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

test("team room backups export and restore messages, dependencies and unverified artifacts",()=>{
  const room=createTeamRoom("Build portable AI Space team rooms");
  postTeamMessage(room.id,"architect","design","Keep room state local and portable.");
  const first=assignTeamTask(room.id,"Design schema","Define safe bounds.","architect");
  updateTeamTask(room.id,first.id,"running");
  updateTeamTask(room.id,first.id,"completed","Schema and validation rules recorded.");
  const second=assignTeamTask(room.id,"Build import","Implement validated restore.","builder",[first.id]);
  updateTeamTask(room.id,second.id,"running");
  submitTeamArtifact(room.id,"builder","Backup and restore module created.",["team-store.js"],"Commit abc123");
  const exported=exportTeamBackup();
  assert.equal(exported.roomCount,1);
  assert.match(exported.backup,/Build portable AI Space team rooms/);
  localStorage.setItem("ai-space.team.v1",JSON.stringify({version:1,rooms:[]}));
  const restored=importTeamBackup({backup:exported.backup});
  assert.equal(restored.imported,1);
  const state=readTeamRoom(room.id);
  assert.equal(state.messages[0].text,"Keep room state local and portable.");
  assert.equal(state.tasks[1].dependsOn[0],first.id);
  assert.equal(state.tasks[1].status,"running");
  assert.equal(state.artifacts[0].evidenceStatus,"unverified");
  assert.equal(state.artifacts[0].attribution,"self-reported-role");
});

test("team backup merge is idempotent and malformed replacement is atomic",()=>{
  const room=createTeamRoom("Keep the existing room safe");
  const backup=exportTeamBackup().backup;
  assert.equal(importTeamBackup({backup}).duplicates,1);
  const malformed={format:"ai-space-team-backup",version:1,rooms:[
    JSON.parse(backup).rooms[0],
    {id:"bad",goal:"Invalid room",status:"active",messages:[],tasks:[],artifacts:[]}
  ]};
  assert.throws(()=>importTeamBackup({backup:JSON.stringify(malformed),mode:"replace"}),/existing rooms were left unchanged/);
  assert.equal(listTeamRooms().length,1);
  assert.equal(listTeamRooms()[0].id,room.id);
  assert.throws(()=>importTeamBackup({backup:"not-json"}),/valid JSON/);
});

test("team backup import rejects cyclic task dependencies",()=>{
  const room=createTeamRoom("Reject cyclic imported dependencies");
  const first=assignTeamTask(room.id,"First","A","architect");
  const second=assignTeamTask(room.id,"Second","B","builder",[first.id]);
  const payload=JSON.parse(exportTeamBackup().backup);
  payload.rooms[0].tasks[0].dependsOn=[second.id];
  assert.throws(()=>importTeamBackup({backup:JSON.stringify(payload)}),/No valid team rooms/);
  assert.equal(listTeamRooms().length,1);
  assert.equal(readTeamRoom(room.id).tasks[0].dependsOn.length,0);
});

test("team backup merge preserves existing rooms when local capacity is full",()=>{
  for(let i=0;i<12;i++) assert.ok(createTeamRoom("Existing room "+i));
  const before=listTeamRooms().map(room=>room.id);
  const payload=JSON.parse(exportTeamBackup().backup);
  payload.rooms.push({id:"team-imported123",goal:"An extra imported room",status:"active",createdAt:null,updatedAt:null,messages:[],tasks:[],artifacts:[]});
  const result=importTeamBackup({backup:JSON.stringify(payload)});
  assert.equal(result.duplicates,12);
  assert.equal(result.capacitySkipped,1);
  assert.equal(result.totalRooms,12);
  assert.deepEqual(new Set(listTeamRooms().map(room=>room.id)),new Set(before));
  assert.throws(()=>importTeamBackup({backup:JSON.stringify({format:"ai-space-team-backup",version:1,rooms:Array.from({length:13},(_,i)=>({id:"team-imported"+String(i).padStart(4,"0"),goal:"Imported room "+i,status:"active",messages:[],tasks:[],artifacts:[]}))}),mode:"replace"}),/at most 12 rooms/);
});

test("team backup import cannot mark a dependent task running before its prerequisite completes",()=>{
  const room=createTeamRoom("Preserve task dependency enforcement");
  const first=assignTeamTask(room.id,"Prerequisite","Not yet complete.","researcher");
  const second=assignTeamTask(room.id,"Dependent","Must wait.","builder",[first.id]);
  const payload=JSON.parse(exportTeamBackup().backup);
  payload.rooms[0].tasks.find(task=>task.id===second.id).status="running";
  assert.throws(()=>importTeamBackup({backup:JSON.stringify(payload)}),/No valid team rooms/);
  assert.equal(readTeamRoom(room.id).tasks.find(task=>task.id===second.id).status,"pending");
});
