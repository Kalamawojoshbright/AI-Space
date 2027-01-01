const STORAGE_KEY = "ai-space.integration-evidence.v1";
const MAX_ENTRIES = 200;
const CATEGORIES = new Set(["local","github","browser","mcp","inspection","discovery","integration"]);
const STATUSES = new Set(["success","error","blocked"]);

function cleanText(value, max=120) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0,max);
}
function cleanOrigin(value) {
  try {
    const url = new URL(String(value));
    if (!["https:","http:"].includes(url.protocol) || url.username || url.password) return "";
    return url.origin;
  } catch { return ""; }
}
export function normalizeIntegrationEvidence(input={}) {
  const toolName = cleanText(input.toolName,120);
  const status = STATUSES.has(input.status) ? input.status : "";
  if (!toolName || !status) return null;
  const category = CATEGORIES.has(input.category) ? input.category : "integration";
  const duration = Number(input.durationMs);
  const timestamp = Number(input.timestamp);
  return {
    id: cleanText(input.id,80) || `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,
    toolName, category, status,
    peerOrigin: cleanOrigin(input.peerOrigin),
    durationMs: Number.isFinite(duration) ? Math.max(0,Math.min(600000,Math.round(duration))) : 0,
    at: Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp).toISOString() : new Date().toISOString()
  };
}
function readEntries(storage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(item => normalizeIntegrationEvidence(item)) : [];
  } catch { return []; }
}
export function recordIntegrationEvidence(input, storage=globalThis.localStorage) {
  const entry = normalizeIntegrationEvidence(input);
  if (!entry || !storage) return {saved:false,reason:"invalid-or-storage-unavailable"};
  try {
    const entries = readEntries(storage);
    entries.push(entry);
    storage.setItem(STORAGE_KEY,JSON.stringify(entries.slice(-MAX_ENTRIES)));
    if (typeof CustomEvent === "function" && typeof globalThis.dispatchEvent === "function") {
      globalThis.dispatchEvent(new CustomEvent("ai-space-integration-evidence"));
    }
    return {saved:true,entry};
  } catch { return {saved:false,reason:"storage-write-failed"}; }
}
export function listIntegrationEvidence({limit=50,category="",status=""}={},storage=globalThis.localStorage) {
  const entries=readEntries(storage).filter(item=>(!category||item.category===category)&&(!status||item.status===status));
  const bounded=Math.max(1,Math.min(200,Number.isFinite(Number(limit))?Math.floor(Number(limit)):50));
  return {entries:entries.slice(-bounded).reverse(),total:entries.length,retentionLimit:MAX_ENTRIES,storage:"browser-local",privacy:"Stores tool name, category, origin, outcome, time and duration only; never stores request bodies, credentials or raw tool output."};
}
export function summarizeIntegrationEvidence(storage=globalThis.localStorage) {
  const {entries,total}=listIntegrationEvidence({limit:MAX_ENTRIES},storage);
  const summary={total,success:0,error:0,blocked:0,categories:{},tools:{}};
  for(const item of entries){
    summary[item.status]=(summary[item.status]||0)+1;
    summary.categories[item.category]=(summary.categories[item.category]||0)+1;
    summary.tools[item.toolName]=(summary.tools[item.toolName]||0)+1;
  }
  return {...summary,retentionLimit:MAX_ENTRIES,storage:"browser-local",note:"An attempt record is evidence that a tool call was recorded, not independent proof that the external system behaved correctly."};
}
