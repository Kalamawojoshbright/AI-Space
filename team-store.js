const KEY = "ai-space.team.v1";
const MAX_ROOMS = 12;
const MAX_MESSAGES = 100;
const MAX_TASKS = 30;
const MAX_ARTIFACTS = 30;
const ROLES = new Set(["coordinator","architect","builder","reviewer","tester","researcher","visitor"]);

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
        result:clean(t.result,1000),updatedAt:t.updatedAt||null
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
  const task={id:id("task"),title:cleanTitle,description:clean(description,1000),assignedTo,dependsOn:[...dependsOn],status:"pending",result:"",updatedAt:new Date().toISOString()};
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
  return read().rooms.map(r=>({id:r.id,goal:r.goal,status:r.status,createdAt:r.createdAt,updatedAt:r.updatedAt,messageCount:r.messages.length,taskCount:r.tasks.length,artifactCount:r.artifacts.length}));
}

const TEAM_BACKUP_FORMAT="ai-space-team-backup";
const TEAM_BACKUP_VERSION=1;
const MAX_TEAM_BACKUP_CHARS=2_000_000;
function validTeamId(value,prefix){return typeof value==="string"&&new RegExp("^"+prefix+"-[A-Za-z0-9-]{8,100}$").test(value);}
function normalizeImportedRoom(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||!validTeamId(raw.id,"team")) return null;
  const goal=clean(raw.goal,500);
  if(goal.length<3||!["active","completed","blocked","cancelled"].includes(raw.status)) return null;
  if(!Array.isArray(raw.messages)||raw.messages.length>MAX_MESSAGES||!Array.isArray(raw.tasks)||raw.tasks.length>MAX_TASKS||!Array.isArray(raw.artifacts)||raw.artifacts.length>MAX_ARTIFACTS) return null;
  const messageIds=new Set(),taskIds=new Set(),artifactIds=new Set();
  const messages=[];
  for(const m of raw.messages){
    if(!m||!validTeamId(m.id,"msg")||messageIds.has(m.id)||!ROLES.has(m.agent)) return null;
    const text=clean(m.text,4000);
    if(!text) return null;
    messageIds.add(m.id);
    messages.push({id:m.id,agent:m.agent,attribution:"self-reported-role",kind:clean(m.kind||"message",24),text,timestamp:clean(m.timestamp,40)||null});
  }
  const tasks=[];
  for(const t of raw.tasks){
    if(!t||!validTeamId(t.id,"task")||taskIds.has(t.id)||!ROLES.has(t.assignedTo)||["visitor","coordinator"].includes(t.assignedTo)) return null;
    if(!["pending","running","completed","blocked"].includes(t.status)||!Array.isArray(t.dependsOn)||t.dependsOn.length>11||new Set(t.dependsOn).size!==t.dependsOn.length) return null;
    const title=clean(t.title,160),result=clean(t.result,1000);
    if(!title||(t.status==="completed"&&!result)) return null;
    taskIds.add(t.id);
    tasks.push({id:t.id,title,description:clean(t.description,1000),dependsOn:t.dependsOn.slice(),assignedTo:t.assignedTo,status:t.status,result,updatedAt:clean(t.updatedAt,40)||null});
  }
  for(const t of tasks) if(t.dependsOn.some(dep=>dep===t.id||!taskIds.has(dep))) return null;
  const taskById=new Map(tasks.map(task=>[task.id,task]));
  for(const task of tasks) if(["running","completed"].includes(task.status)&&task.dependsOn.some(dep=>taskById.get(dep)?.status!=="completed")) return null;
  const visiting=new Set(),visited=new Set();
  function hasCycle(taskId){
    if(visiting.has(taskId)) return true;
    if(visited.has(taskId)) return false;
    visiting.add(taskId);
    const task=tasks.find(item=>item.id===taskId);
    for(const dep of task.dependsOn) if(hasCycle(dep)) return true;
    visiting.delete(taskId);visited.add(taskId);return false;
  }
  for(const task of tasks) if(hasCycle(task.id)) return null;
  const artifacts=[];
  for(const a of raw.artifacts){
    if(!a||!validTeamId(a.id,"artifact")||artifactIds.has(a.id)||!ROLES.has(a.agent)||!Array.isArray(a.files)||a.files.length>20) return null;
    const summary=clean(a.summary,1000);
    if(!summary) return null;
    artifactIds.add(a.id);
    artifacts.push({id:a.id,agent:a.agent,attribution:"self-reported-role",evidenceStatus:"unverified",summary,files:a.files.map(x=>clean(x,240)),evidence:clean(a.evidence,1000),timestamp:clean(a.timestamp,40)||null});
  }
  return {id:raw.id,goal,status:raw.status,createdAt:clean(raw.createdAt,40)||null,updatedAt:clean(raw.updatedAt,40)||null,messages,tasks,artifacts};
}
export function exportTeamBackup(){
  const rooms=read().rooms;
  const backup=JSON.stringify({format:TEAM_BACKUP_FORMAT,version:TEAM_BACKUP_VERSION,exportedAt:new Date().toISOString(),rooms});
  if(backup.length>MAX_TEAM_BACKUP_CHARS) throw new Error("Team backup is too large to export in one file.");
  return {format:TEAM_BACKUP_FORMAT,version:TEAM_BACKUP_VERSION,roomCount:rooms.length,backup,privacyNote:"This backup contains team goals, messages, task descriptions/results, file names and evidence notes. Messages and artifacts are self-reported; artifacts remain unverified. Store this file privately."};
}
export function importTeamBackup({backup,mode="merge"}={}){
  if(typeof backup!=="string"||!backup.trim()||backup.length>MAX_TEAM_BACKUP_CHARS) throw new Error("Provide a non-empty team backup under 2 MB.");
  if(!["merge","replace"].includes(mode)) throw new Error("Choose merge or replace mode.");
  let parsed;try{parsed=JSON.parse(backup);}catch{throw new Error("Team backup is not valid JSON.");}
  if(!parsed||parsed.format!==TEAM_BACKUP_FORMAT||parsed.version!==TEAM_BACKUP_VERSION||!Array.isArray(parsed.rooms)) throw new Error("Unsupported AI Space team backup format or version.");
  if(parsed.rooms.length>MAX_ROOMS*2) throw new Error("Backup contains too many team rooms.");
  const valid=parsed.rooms.map(normalizeImportedRoom).filter(Boolean);
  if(!valid.length&&parsed.rooms.length) throw new Error("No valid team rooms were found; nothing was changed.");
  if(mode==="replace"&&valid.length!==parsed.rooms.length) throw new Error("Replace requires every team room to be valid; existing rooms were left unchanged.");
  if(mode==="replace"&&valid.length>MAX_ROOMS) throw new Error("Replace supports at most "+MAX_ROOMS+" rooms; existing rooms were left unchanged.");
  const existing=mode==="replace"?[]:read().rooms;
  const seen=new Set(existing.map(room=>room.id));
  let imported=0,duplicates=0,capacitySkipped=0;
  for(const room of valid){
    if(seen.has(room.id)){duplicates++;continue;}
    if(existing.length>=MAX_ROOMS){capacitySkipped++;continue;}
    existing.unshift(room);seen.add(room.id);imported++;
  }
  if(!write({version:1,rooms:existing})) throw new Error("Could not save imported team rooms in this browser.");
  return {imported,duplicates,skipped:parsed.rooms.length-valid.length,capacitySkipped,totalRooms:existing.length,mode,storage:"browser-local",note:"Imported messages remain self-reported and artifacts remain unverified. This is manual portability, not shared cloud storage or authenticated agent identity."};
}
