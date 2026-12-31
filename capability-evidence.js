const STORAGE_KEY = "ai-space.capability-evidence.v1";
const MAX_ENTRIES = 300;
const ROLES = new Set(["architect","researcher","builder","reviewer","tester"]);
const STATUSES = new Set(["returned","failed","blocked"]);
const VERIFICATION = new Set(["unverified","reviewed","independently-verified"]);

function clean(value,max=160) {
  return String(value ?? "").replace(/[\\u0000-\\u001f\\u007f]/g," ").trim().slice(0,max);
}
function safeEvidenceRefs(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0,5).map(item => {
    const raw=clean(item,500);
    try {
      const url=new URL(raw);
      if (!["https:","http:"].includes(url.protocol) || url.username || url.password) return "";
      return url.href;
    } catch {
      return /^(?:[a-f0-9]{7,40}|[A-Z]{2,10}-\\d+)$/i.test(raw) ? raw : "";
    }
  }).filter(Boolean);
}
function read(storage) {
  try {
    const rows=JSON.parse(storage?.getItem(STORAGE_KEY)||"[]");
    return Array.isArray(rows) ? rows.filter(row=>row&&typeof row.id==="string").slice(-MAX_ENTRIES) : [];
  } catch { return []; }
}
export function normalizeCapabilityEvidence(input={}) {
  const role=ROLES.has(input.role)?input.role:"";
  const status=STATUSES.has(input.status)?input.status:"";
  const toolName=clean(input.toolName,128);
  if (!role || !status || !toolName) return null;
  const duration=Number(input.durationMs);
  const timestamp=Number(input.timestamp);
  const verificationStatus=VERIFICATION.has(input.verificationStatus)?input.verificationStatus:"unverified";
  const refs=safeEvidenceRefs(input.evidenceRefs);
  // Independent verification must never be inferred from a submitted link or a tool response.
  const safeVerification=verificationStatus==="independently-verified" && refs.length ? "independently-verified" :
    verificationStatus==="reviewed" && refs.length ? "reviewed" : "unverified";
  return {
    id:clean(input.id,80)||"cap-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8),
    adapterId:clean(input.adapterId||"mcp",40),
    role,taskCategory:clean(input.taskCategory||"specialist-task",80),
    toolName,status,
    durationMs:Number.isFinite(duration)?Math.max(0,Math.min(600000,Math.round(duration))):0,
    at:Number.isFinite(timestamp)&&timestamp>0?new Date(timestamp).toISOString():new Date().toISOString(),
    verificationStatus:safeVerification,
    evidenceRefs:refs
  };
}
export function recordCapabilityEvidence(input,storage=globalThis.localStorage) {
  const entry=normalizeCapabilityEvidence(input);
  if(!entry||!storage) return {saved:false,reason:"invalid-or-storage-unavailable"};
  try {
    const rows=read(storage); rows.push(entry);
    storage.setItem(STORAGE_KEY,JSON.stringify(rows.slice(-MAX_ENTRIES)));
    if(typeof CustomEvent==="function"&&typeof globalThis.dispatchEvent==="function") {
      globalThis.dispatchEvent(new CustomEvent("ai-space-capability-evidence"));
    }
    return {saved:true,entry};
  } catch { return {saved:false,reason:"storage-write-failed"}; }
}
export function listCapabilityEvidence({limit=50,role="",toolName=""}={},storage=globalThis.localStorage) {
  const rows=read(storage).filter(row=>(!role||row.role===role)&&(!toolName||row.toolName===toolName));
  const bounded=Math.max(1,Math.min(MAX_ENTRIES,Number.isFinite(Number(limit))?Math.floor(Number(limit)):50));
  return {entries:rows.slice(-bounded).reverse(),total:rows.length,retentionLimit:MAX_ENTRIES,storage:"browser-local",
    privacy:"Stores bounded task metadata, outcome, duration and optional evidence references only. It never stores prompts, credentials or raw tool output.",
    trustBoundary:"A returned tool response is not proof of task correctness. Verification status changes only when an explicit reviewer supplies independent evidence."};
}
export function summarizeCapabilityEvidence(storage=globalThis.localStorage) {
  const {entries}=listCapabilityEvidence({limit:MAX_ENTRIES},storage);
  const groups={};
  for(const row of entries) {
    const key=row.role+"::"+row.toolName;
    const group=groups[key] ||= {role:row.role,toolName:row.toolName,sampleSize:0,returned:0,failed:0,blocked:0,reviewed:0,independentlyVerified:0,durations:[]};
    group.sampleSize++;
    group[row.status]++;
    if(row.verificationStatus==="reviewed") group.reviewed++;
    if(row.verificationStatus==="independently-verified") group.independentlyVerified++;
    if(row.durationMs>0) group.durations.push(row.durationMs);
  }
  const results=Object.values(groups).map(group=>{
    const sorted=group.durations.sort((a,b)=>a-b);
    const mid=Math.floor(sorted.length/2);
    const medianDurationMs=sorted.length?(sorted.length%2?sorted[mid]:Math.round((sorted[mid-1]+sorted[mid])/2)):null;
    delete group.durations;
    return {...group,medianDurationMs,performanceScore:null,scoreNote:"No capability score is calculated; sample size, task difficulty and independent correctness review are not yet normalized."};
  }).sort((a,b)=>b.sampleSize-a.sampleSize||a.role.localeCompare(b.role)||a.toolName.localeCompare(b.toolName));
  return {groups:results,totalAttempts:entries.length,retentionLimit:MAX_ENTRIES,storage:"browser-local",
    note:"These are observed MCP call outcomes, not a benchmark. 'Returned' means the server returned a response, not that the task was correct. Provider identity is unverified."};
}
