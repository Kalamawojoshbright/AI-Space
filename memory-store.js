const MEMORY_KEY = "ai-space.memory.v1";
const MAX_TASK_MATCHES = 20;
const MAX_PARTNER_CALLS = 50;

function emptyMemory() {
  return {
    version: 1,
    preferences: {
      rememberTaskHistory: true,
      rememberPartnerCalls: true
    },
    taskMatches: [],
    partnerCalls: []
  };
}

function getStorage() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readMemory() {
  const storage = getStorage();
  if (!storage) return emptyMemory();
  try {
    const parsed = JSON.parse(storage.getItem(MEMORY_KEY) || "null");
    if (!parsed || parsed.version !== 1) return emptyMemory();
    const defaults = emptyMemory();
    return {
      ...defaults,
      ...parsed,
      preferences: { ...defaults.preferences, ...(parsed.preferences || {}) },
      taskMatches: Array.isArray(parsed.taskMatches) ? parsed.taskMatches.slice(0, MAX_TASK_MATCHES) : [],
      partnerCalls: Array.isArray(parsed.partnerCalls) ? parsed.partnerCalls.slice(0, MAX_PARTNER_CALLS) : []
    };
  } catch {
    return emptyMemory();
  }
}

function writeMemory(memory) {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(MEMORY_KEY, JSON.stringify(memory));
    return true;
  } catch {
    return false;
  }
}

export function setMemoryPreference(name, enabled) {
  if (!["rememberTaskHistory", "rememberPartnerCalls"].includes(name)) return false;
  const memory = readMemory();
  memory.preferences[name] = Boolean(enabled);
  return writeMemory(memory);
}

export function rememberTaskMatch(task, result) {
  const memory = readMemory();
  if (!memory.preferences.rememberTaskHistory) return false;
  const candidates = Array.isArray(result?.candidates) ? result.candidates.slice(0, 8) : [];
  memory.taskMatches.unshift({
    timestamp: new Date().toISOString(),
    task: String(task || "").slice(0, 300),
    source: String(result?.source || "unknown").slice(0, 120),
    candidates: candidates.map(candidate => ({
      name: String(candidate.name || "").slice(0, 160),
      siteUrl: String(candidate.siteUrl || "").slice(0, 500),
      networkUrl: String(candidate.networkUrl || "").slice(0, 500),
      matchedTerms: Array.isArray(candidate.matchedTerms) ? candidate.matchedTerms.slice(0, 20).map(term => String(term).slice(0, 100)) : [],
      matchEvidence: Array.isArray(candidate.matchEvidence) ? candidate.matchEvidence.slice(0, 20).map(item => ({
        queryTerm: String(item.queryTerm || "").slice(0, 80),
        matchedTerm: String(item.matchedTerm || "").slice(0, 80),
        matchType: String(item.matchType || "").slice(0, 40),
        field: String(item.field || "").slice(0, 40)
      })) : []
    }))
  });
  memory.taskMatches = memory.taskMatches.slice(0, MAX_TASK_MATCHES);
  return writeMemory(memory);
}

// Store only partner metadata. Never persist requestPayload, chat text, model keys,
// response text, credentials or the raw runtime trace event.
export function rememberPartnerCall(event) {
  const memory = readMemory();
  if (!memory.preferences.rememberPartnerCalls) return false;
  let peerOrigin = "";
  const rawPeer = String(event?.peerOrigin || "");
  try {
    let parsed;
    try { parsed = new URL(rawPeer); }
    catch { parsed = new URL("https://" + rawPeer); }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    peerOrigin = parsed.origin;
  } catch { return false; }
  const wall = Number(event?.wall);
  memory.partnerCalls.unshift({
    timestamp: new Date(Number.isFinite(wall) && wall > 0 ? wall : Date.now()).toISOString(),
    brand: String(event?.brand || "").slice(0, 120),
    network: String(event?.network || "").slice(0, 120),
    peerOrigin,
    status: event?.status === "error" ? "error" : "success",
    durationMs: Number.isFinite(Number(event?.durationMs)) ? Math.max(0, Math.round(Number(event.durationMs))) : null
  });
  memory.partnerCalls = memory.partnerCalls.slice(0, MAX_PARTNER_CALLS);
  return writeMemory(memory);
}

export function getMemorySummary() {
  const memory = readMemory();
  return {
    taskMatches: memory.taskMatches.length,
    partnerCalls: memory.partnerCalls.length,
    uniquePartners: new Set(memory.partnerCalls.map(item => item.peerOrigin)).size,
    preferences: { ...memory.preferences },
    lastTaskAt: memory.taskMatches[0]?.timestamp || null,
    lastPartnerCallAt: memory.partnerCalls[0]?.timestamp || null
  };
}

export function clearMemory() {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.removeItem(MEMORY_KEY);
    return true;
  } catch {
    return false;
  }
}
