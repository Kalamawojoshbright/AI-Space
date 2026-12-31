const KEY = "ai-space.team.v1";
const MAX_ROOMS = 12;
const MAX_MESSAGES = 100;
const MAX_TASKS = 30;
const MAX_ARTIFACTS = 30;
const ROLES = new Set(["coordinator","architect","builder","reviewer","tester","researcher","visitor"]);
const SPECIALIST_TO_ROLE = Object.freeze({
  ai_space_architect:"architect",
  ai_space_builder:"builder",
  ai_space_reviewer:"reviewer",
  ai_space_tester:"tester",
  ai_space_researcher:"researcher"
});
const MAX_SPECIALIST_CALLS_PER_TASK = 5;

function storage() {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}
function clean(value, max) { return String(value ?? "").trim().slice(0, max); }
function id(prefix) {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? prefix + "-" + crypto.randomUUID()
    : prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}
function empty() { return {version:1,rooms:[]}; }
function read() {
  const store=storage(); if(!store) return empty();
  try {
    const data=JSON.parse(store.getItem(KEY)||"null");
    if(data?.version!==1 || !Array.isArray(data.rooms)) return empty();
    return {version:1,rooms:data.rooms.filter(r=>r&&typeof r.id==="string"&&typeof r.goal==="string").slice(0,MAX_ROOMS).map(r=>({
      id:r.id,goal:clean(r.goal,500),status:["active","completed","blocked","cancelled"].includes(r.status)?r.status:"active",
      createdAt:r.createdAt||null,updatedAt:r.updatedAt||null,
      messages:Array.isArray(r.messages)?r.messages.filter(m=>m&&typeof m.id==="string").slice(-MAX_MESSAGES).map(m=>({
        id:m.id,agent:ROLES.has(m.agent)?m.agent:"coordinator",attribution:"self-reported-role",kind:clean(m.kind||"message",24),
        text:clean(m.text,4000),timestamp:m.timestamp||null
      })):[],
      tasks:Array.isArray(r.tasks)?r.tasks.filter(t=>t&&typeof t.id==="string").slice(0,MAX_TASKS).map(t=>({
        id:t.id,title:clean(t.title,160),description:clean(t.description,1000),dependsOn:Array.isArray(t.dependsOn)?t.dependsOn.filter(dep=>typeof dep==="string").slice(0,11):[],
        assignedTo:ROLES.has(t.assignedTo)?t.assignedTo:"builder",
        status:["pending","running","completed","blocked"].includes(t.status)?t.status:"pending",
        result:clean(t.result,1000),
        specialistCalls:Array.isArray(t.specialistCalls)?t.specialistCalls.filter(call=>call&&typeof call.id==="string").slice(-MAX_SPECIALIST_CALLS_PER_TASK).map(call=>({
          id:call.id,specialistTool:Object.keys(SPECIALIST_TO_ROLE).includes(call.specialistTool)?call.specialistTool:"",
          outcome:["returned","runtime-error"].includes(call.outcome)?call.outcome:"runtime-error",
          summary:clean(call.summary,500),attribution:"coordinator-reported",identityStatus:"unverified",
          evidenceStatus:"unverified",timestamp:call.timestamp||null
        })).filter(call=>call.specialistTool):[],updatedAt:t.updatedAt||null
      })):[],
      artifacts:Array.isArray(r.artifacts)?r.artifacts.filter(a=>a&&typeof a.id==="string").slice(0,MAX_ARTIFACTS).map(a=>({
        id:a.id,agent:ROLES.has(a.agent)?a.agent:"builder",attribution:"self-reported-role",evidenceStatus:"unverified",
        summary:clean(a.summary,1000),files:Array.isArray(a.files)?a.files.slice(0,20).map(f=>clean(f,240)):[],
        evidence:clean(a.evidence,1000),timestamp:a.timestamp||null
      })):[],
    }))};
  } catch { return empty(); }
}
function write(data) {
  const store=storage(); if(!store) return false;
  try { store.setItem(KEY,JSON.stringify(data)); if(typeof window!=="undefined" && typeof window.dispatchEvent==="function" && typeof Event!=="undefined") window.dispatchEvent(new Event("ai-space-team-update")); return true; } catch { return false; }
}
function findRoom(data, roomId) { return data.rooms.find(r=>r.id===roomId); }

export function createTeamRoom(goal) {
  const cleanGoal=clean(goal,500); if(cleanGoal.length<3) return false;
  const data=read(); if(data.rooms.length>=MAX_ROOMS) data.rooms.pop();
  const now=new Date().toISOString();
  const room={id:id("team"),goal:cleanGoal,status:"active",createdAt:now,updatedAt:now,messages:[],tasks:[],artifacts:[]};
  data.rooms.unshift(room);
  return write(data)?{id:room.id,goal:room.goal,status:room.status}:false;
}
export function postTeamMessage(roomId, agent, kind, message) {
  if(!ROLES.has(agent)) return false;
  const text=clean(message,4000); if(!text) return false;
  const data=read(),room=findRoom(data,roomId); if(!room||room.status!=="active"||room.messages.length>=MAX_MESSAGES) return false;
  const item={id:id("msg"),agent,attribution:"self-reported-role",kind:clean(kind||"message",24),text,timestamp:new Date().toISOString()};
  room.messages.push(item); room.updatedAt=item.timestamp;
  return write(data)?item:false;
}
export function readTeamRoom(roomId) {
  const room=findRoom(read(),roomId); if(!room) return false;
  return {id:room.id,goal:room.goal,status:room.status,messages:room.messages.map(m=>({...m})),tasks:room.tasks.map(t=>({...t})),artifacts:room.artifacts.map(a=>({...a,files:[...a.files]}))};
}
export function assignTeamTask(roomId, title, description, assignedTo, dependsOn=[]) {
  if(!ROLES.has(assignedTo)||assignedTo==="visitor"||assignedTo==="coordinator") return false;
  const cleanTitle=clean(title,160); if(!cleanTitle) return false;
  const data=read(),room=findRoom(data,roomId); if(!room||room.status!=="active"||room.tasks.length>=MAX_TASKS) return false;
  if(!Array.isArray(dependsOn)||dependsOn.length>11||new Set(dependsOn).size!==dependsOn.length||dependsOn.some(dep=>typeof dep!=="string"||!room.tasks.some(existing=>existing.id===dep))) return false;
  const task={id:id("task"),title:cleanTitle,description:clean(description,1000),assignedTo,dependsOn:[...dependsOn],status:"pending",result:"",specialistCalls:[],updatedAt:new Date().toISOString()};
  room.tasks.push(task); room.updatedAt=task.updatedAt;
  return write(data)?{...task}:false;
}
export function updateTeamTask(roomId, taskId, status, result="") {
  if(!["running","completed","blocked"].includes(status)) return false;
  const data=read(),room=findRoom(data,roomId),task=room?.tasks.find(t=>t.id===taskId);
  if(!task||room.status!=="active") return false;
  const transitions={pending:["running","blocked"],running:["completed","blocked"],blocked:["running"],completed:[]};
  if(!transitions[task.status]?.includes(status)) return false;
  if(status==="running" && task.dependsOn.some(dep=>room.tasks.find(item=>item.id===dep)?.status!=="completed")) return false;
  if(status==="completed" && !clean(result,1000)) return false;
  task.status=status; task.result=clean(result,1000); task.updatedAt=new Date().toISOString(); room.updatedAt=task.updatedAt;
  return write(data)?{...task}:false;
}
/**
 * Record the coordinator's report of a specialist tool invocation.
 * This is an auditable local note, not runtime-signed proof of a call or identity.
 */
export function recordTeamSpecialistCall(roomId, taskId, specialistTool, outcome, summary) {
  const expectedRole = SPECIALIST_TO_ROLE[specialistTool];
  const cleanSummary = clean(summary, 500);
  if (!expectedRole || !["returned","runtime-error"].includes(outcome) || !cleanSummary) return false;
  const data=read(),room=findRoom(data,roomId),task=room?.tasks.find(item=>item.id===taskId);
  if (!task || room.status!=="active" || task.assignedTo!==expectedRole ||
      (outcome==="returned" && !["running","completed","blocked"].includes(task.status)) ||
      (outcome==="runtime-error" && task.status==="completed")) return false;
  const calls=Array.isArray(task.specialistCalls)?task.specialistCalls:[];
  if (calls.length>=MAX_SPECIALIST_CALLS_PER_TASK) return false;
  const item={
    id:id("specialist-call"),specialistTool,outcome,summary:cleanSummary,
    attribution:"coordinator-reported",identityStatus:"unverified",evidenceStatus:"unverified",
    timestamp:new Date().toISOString()
  };
  calls.push(item);
  task.specialistCalls=calls;
  task.updatedAt=item.timestamp;
  room.updatedAt=item.timestamp;
  return write(data)?{...item}:false;
}

export function submitTeamArtifact(roomId, agent, summary, files=[], evidence="") {
  if(!ROLES.has(agent)) return false;
  const cleanSummary=clean(summary,1000); if(!cleanSummary) return false;
  const data=read(),room=findRoom(data,roomId); if(!room||room.status!=="active"||room.artifacts.length>=MAX_ARTIFACTS) return false;
  const artifact={id:id("artifact"),agent,attribution:"self-reported-role",evidenceStatus:"unverified",summary:cleanSummary,files:Array.isArray(files)?files.slice(0,20).map(f=>clean(f,240)):[],evidence:clean(evidence,1000),timestamp:new Date().toISOString()};
  room.artifacts.push(artifact); room.updatedAt=artifact.timestamp;
  return write(data)?{...artifact}:false;
}
export function closeTeamRoom(roomId,status) {
  if(!["completed","blocked","cancelled"].includes(status)) return false;
  const data=read(),room=findRoom(data,roomId); if(!room||room.status!=="active") return false;
  room.status=status; room.updatedAt=new Date().toISOString();
  return write(data)?{id:room.id,status}:false;
}
export function listTeamRooms() {
  return read().rooms.map(r=>({id:r.id,goal:r.goal,status:r.status,createdAt:r.createdAt,updatedAt:r.updatedAt,messageCount:r.messages.length,taskCount:r.tasks.length,artifactCount:r.artifacts.length,specialistCallCount:r.tasks.reduce((count,task)=>count+(Array.isArray(task.specialistCalls)?task.specialistCalls.length:0),0)}));
}
