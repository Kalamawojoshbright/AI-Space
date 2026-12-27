const MAX_TEXT = 1_000_000;
const MAX_NETWORKS = 12;
const MAX_PEER_REFERENCES = 100;

function siteBase(value) {
  const url = new URL(String(value || "").trim());
  if (url.protocol !== "https:") throw new Error("Use a public HTTPS website address.");
  if (url.username || url.password) throw new Error("Website URLs must not contain credentials.");
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".local")) {
    throw new Error("Local and private network addresses are not inspected.");
  }
  if (/^\[.*\]$/.test(url.hostname) || /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname) ||
      /^(127\.|10\.|192\.168\.|169\.254\.)/.test(url.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(url.hostname)) {
    throw new Error("IP-literal and private network addresses are not inspected; use a public hostname.");
  }
  url.search = "";
  url.hash = "";
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}

async function readText(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { mode: "cors", credentials: "omit", redirect: "error", cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > MAX_TEXT) throw new Error("File is larger than the 1 MB inspection limit.");
    const text = await response.text();
    if (text.length > MAX_TEXT) throw new Error("File is larger than the 1 MB inspection limit.");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(url) {
  const raw = await readText(url);
  try { return JSON.parse(raw); }
  catch { throw new Error("The public file is not valid JSON: " + url.href); }
}

function check(label, ok, detail) {
  return { label, ok: Boolean(ok), detail: String(detail || "") };
}

export async function getAgentDirectory(query = "") {
  const localDirectoryUrl = new URL("./docs/agentic_websites.md", import.meta.url);
  const liveDirectoryUrl = new URL("https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md");
  let markdown;
  let source = "bundled snapshot";
  try {
    markdown = await readText(liveDirectoryUrl, 7000);
    source = "live Open Agentic Web repository";
  } catch {
    markdown = await readText(localDirectoryUrl);
  }
  const rows = markdown.split(/\r?\n/).filter(line => line.startsWith("|") && !line.includes("---"));
  const entries = [];
  for (const line of rows) {
    const match = line.match(/^\|\s*(https?:\/\/[^|]+)\|\s*([^|]+)\|\s*(.*?)\|\s*([^|]*)\|\s*\[Link\]\((https?:\/\/[^)]+)\)\s*\|$/i);
    if (!match) continue;
    entries.push({
      siteUrl: match[1].trim(),
      name: match[2].trim(),
      description: match[3].trim(),
      networkUrl: match[5].trim(),
      team: match[4].trim()
    });
  }
  const term = String(query || "").trim().toLowerCase();
  const filtered = term ? entries.filter(item => (item.name + " " + item.description + " " + item.siteUrl).toLowerCase().includes(term)) : entries;
  return {
    source,
    live: source === "live Open Agentic Web repository",
    total: entries.length,
    matched: filtered.length,
    query: term,
    entries: filtered.slice(0, 300)
  };
}

export async function inspectAgentSite(input) {
  const base = siteBase(input);
  const checks = [];
  const manifestUrl = new URL("agent-manifest.json", base);
  let manifest;
  try {
    manifest = await readJson(manifestUrl);
    checks.push(check("Manifest is publicly readable", true, manifestUrl.href + " (browser fetch succeeded; CORS permitted this origin)."));
  } catch (error) {
    checks.push(check("Manifest is publicly readable", false, error.message + ". Check the URL, HTTPS, file path and CORS headers."));
    return { status: "FAIL", siteUrl: base.href, checks, networks: [], limitations: ["No manifest was read, so no network or behavioural claims were tested."] };
  }

  const declaredNetworks = Array.isArray(manifest.networks) ? manifest.networks : [];
  checks.push(check("Manifest has a networks list", declaredNetworks.length > 0, declaredNetworks.length + " network entries declared."));
  if (!declaredNetworks.length) {
    return { status: "FAIL", siteUrl: base.href, brand: manifest.brand || "", checks, networks: [], limitations: ["The manifest did not declare any networks."] };
  }

  const networks = [];
  const peerReferences = [];
  const allowedPeerOrigins = new Set();
  const deniedPeerOrigins = new Set();
  for (const peer of Array.isArray(manifest.allowed_peers) ? manifest.allowed_peers : []) {
    try { allowedPeerOrigins.add(new URL(peer).origin); } catch {}
  }
  for (const peer of Array.isArray(manifest.peer_policy?.deny_origins) ? manifest.peer_policy.deny_origins : []) {
    try { deniedPeerOrigins.add(new URL(peer).origin); } catch {}
  }
  const peerPolicyMode = String(manifest.peer_policy?.mode || "").toLowerCase();
  const seenPeerReferences = new Set();
  const selected = declaredNetworks.slice(0, MAX_NETWORKS);
  checks.push(check("Network count is within inspection limit", declaredNetworks.length <= MAX_NETWORKS,
    declaredNetworks.length <= MAX_NETWORKS ? selected.length + " networks selected." : "Only the first " + MAX_NETWORKS + " networks were inspected."));

  for (const entry of selected) {
    const name = typeof entry.name === "string" ? entry.name : "";
    const front = typeof entry.front_man === "string" ? entry.front_man : "";
    const networkPath = typeof entry.hocon === "string" ? entry.hocon : "";
    if (!name || !front || !networkPath) {
      networks.push({ name: name || "(unnamed)", ok: false, detail: "Missing name, front_man or hocon in manifest." });
      continue;
    }
    let networkUrl;
    try {
      networkUrl = new URL(networkPath, base);
      if (networkUrl.origin !== base.origin || networkUrl.protocol !== "https:") throw new Error("Network file must be HTTPS and on the same origin as the manifest.");
      const network = await readJson(networkUrl);
      const agents = Array.isArray(network.tools) ? network.tools : [];
      for (const agent of agents) {
        for (const ref of Array.isArray(agent?.tools) ? agent.tools : []) {
          if (typeof ref !== "string" || peerReferences.length >= MAX_PEER_REFERENCES) continue;
          let peerUrl;
          try { peerUrl = new URL(ref); } catch { continue; }
          if (peerUrl.protocol !== "https:" && peerUrl.protocol !== "http:") continue;
          if (peerUrl.origin === base.origin) continue;
          const key = (agent.name || "(unnamed)") + "|" + peerUrl.href;
          if (seenPeerReferences.has(key)) continue;
          seenPeerReferences.add(key);
          const denied = deniedPeerOrigins.has(peerUrl.origin);
          const allowed = !denied && (peerPolicyMode === "open" || (peerPolicyMode === "closed" && allowedPeerOrigins.has(peerUrl.origin)));
          const policyStatus = denied ? "denied" : peerPolicyMode === "open" ? "allowed" : peerPolicyMode === "closed" ? (allowed ? "allowed" : "not-allowlisted") : "unknown";
          peerReferences.push({
            agent: agent.name || "(unnamed)",
            url: peerUrl.href,
            origin: peerUrl.origin,
            policyStatus,
            policyMode: peerPolicyMode || "unspecified"
          });
        }
      }
      const frontAgent = agents.find(agent => agent && agent.name === front);
      const tools = frontAgent && Array.isArray(frontAgent.tools) ? frontAgent.tools : [];
      const ok = Boolean(frontAgent && frontAgent.function && frontAgent.function.parameters && typeof frontAgent.instructions === "string");
      networks.push({
        name,
        frontMan: front,
        description: entry.description || network.metadata?.description || "",
        url: networkUrl.href,
        agentCount: agents.length,
        frontTools: tools.length,
        ok,
        detail: ok ? "Front-agent definition and callable tool list are present." : "Front agent is missing or incomplete."
      });
    } catch (error) {
      networks.push({ name, frontMan: front, url: networkUrl ? networkUrl.href : networkPath, ok: false, detail: error.message });
    }
  }

  const validNetworks = networks.filter(item => item.ok).length;
  checks.push(check("Published network files are readable", validNetworks === networks.length && networks.length > 0, validNetworks + " of " + networks.length + " network files were readable and parsed."));
  checks.push(check("Front agents are declared", validNetworks === networks.length && networks.length > 0, validNetworks + " of " + networks.length + " front-agent definitions passed the structural check."));
  const peers = Array.isArray(manifest.allowed_peers) ? manifest.allowed_peers : [];
  checks.push(check("Peer policy is declared", Boolean(manifest.peer_policy && manifest.peer_policy.mode), manifest.peer_policy?.mode ? "Peer policy mode: " + manifest.peer_policy.mode + "." : "No peer policy mode was declared."));
  checks.push(check("Declared external peer references", true,
    peerReferences.length + " external URL reference(s) found in published agent tool lists; they were not contacted. " +
    peerReferences.filter(item => item.policyStatus === "allowed").length + " are allowed by the declared policy, " +
    peerReferences.filter(item => item.policyStatus === "not-allowlisted").length + " are not in the closed allowlist, and " +
    peerReferences.filter(item => item.policyStatus === "denied").length + " are explicitly denied."));
  const passed = checks.filter(item => item.ok).length;
  const status = checks.every(item => item.ok) ? "STATIC PASS" : (passed > 0 ? "PARTIAL" : "FAIL");
  return {
    status,
    siteUrl: base.href,
    brand: manifest.brand || "",
    networkCount: declaredNetworks.length,
    validNetworks,
    allowedPeerCount: peers.length,
    peerPolicyMode: peerPolicyMode || "unspecified",
    peerReferences,
    checks,
    networks,
    limitations: [
      "This is a static publication and browser-access check, not a full conformance certification.",
      "It does not execute an agent, test task performance, prove safety, verify identity or guarantee future availability.",
      "A readable file proves only that this browser could fetch it at inspection time."
    ]
  };
}

const CAPABILITY_GROUPS = [
  ["security","secure","safety","audit","audits","auditing","review","reviews","inspect","inspection","vulnerability","vulnerabilities","threat","threats","privacy","trust","malicious","risk","risks","prompt","injection"],
  ["code","coding","programming","software","repository","repositories","repo","debug","debugging","developer","development","script","scripts","testing","test"],
  ["research","investigate","investigation","analysis","analyze","analyse","report","reports","paper","papers","source","sources","summarize","summarise","summary"],
  ["education","learning","learn","teach","teacher","tutor","student","school","lesson","study"],
  ["agriculture","farming","farmer","crop","crops","soil","plant","plants","livestock"],
  ["image","images","photo","photos","picture","pictures","visual","vision","design","graphic","graphics"],
  ["audio","voice","speech","transcribe","transcription","tts","text-to-speech","sound"],
  ["write","writing","draft","content","copy","translate","translation","summary","summarize","summarise"]
];
const MATCH_STOP_WORDS = new Set(["the","and","for","with","from","that","this","can","could","would","should","help","find","agent","agents","website","websites","please","need","want","explain","explains","using","use","about","into","their","them","what","which","who","how","does","make","get","give","me","my","a","an","to","of","on","in"]);
function matchTokens(value) {
  return new Set(String(value || "").toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || []);
}
function capabilitySynonym(term, candidateTokens) {
  for (const group of CAPABILITY_GROUPS) {
    if (!group.includes(term)) continue;
    const found = group.find(word => word !== term && candidateTokens.has(word));
    if (found) return found;
  }
  return null;
}
export async function recommendAgentsForTask(task) {
  const request = String(task || "").trim().slice(0, 300);
  if (!request) throw new Error("Describe the task so candidate agents can be matched.");
  const directory = await getAgentDirectory();
  const terms = [...new Set(request.toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}/g) || [])]
    .filter(word => !MATCH_STOP_WORDS.has(word));
  const candidates = directory.entries.map(item => {
    const nameTokens = matchTokens(item.name);
    const descriptionTokens = matchTokens(item.description);
    const evidence = [];
    let rank = 0;
    for (const term of terms) {
      if (nameTokens.has(term)) {
        evidence.push({queryTerm:term, matchedTerm:term, matchType:"exact", field:"name"});
        rank += 4;
        continue;
      }
      if (descriptionTokens.has(term)) {
        evidence.push({queryTerm:term, matchedTerm:term, matchType:"exact", field:"description"});
        rank += 3;
        continue;
      }
      const nameSynonym = capabilitySynonym(term, nameTokens);
      if (nameSynonym) {
        evidence.push({queryTerm:term, matchedTerm:nameSynonym, matchType:"capability synonym", field:"name"});
        rank += 2;
        continue;
      }
      const descriptionSynonym = capabilitySynonym(term, descriptionTokens);
      if (descriptionSynonym) {
        evidence.push({queryTerm:term, matchedTerm:descriptionSynonym, matchType:"capability synonym", field:"description"});
        rank += 1;
      }
    }
    return {
      name: item.name,
      description: item.description,
      siteUrl: item.siteUrl,
      networkUrl: item.networkUrl,
      matchedTerms: evidence.map(item => item.matchType === "exact" ? item.queryTerm : item.queryTerm + " ↔ " + item.matchedTerm),
      matchEvidence: evidence,
      matchCount: evidence.length,
      rank
    };
  }).filter(item => item.matchCount > 0)
    .sort((a,b) => b.rank - a.rank || b.matchCount - a.matchCount || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map(({rank, ...candidate}) => candidate);
  return {
    task: request,
    source: directory.source,
    method: "Weighted keyword overlap: exact name matches rank above exact description matches, which rank above explicit capability-synonym matches. Each match is shown as evidence.",
    candidates,
    limitations: [
      "These are discovery candidates, not performance recommendations or endorsements.",
      "Matching is lexical, not semantic; relevant agents may be missed and unrelated matches may appear.",
      "Capability synonyms improve recall but can introduce false matches; inspect the evidence and the published network.",
      "AI Space has not executed these agents or tested their task performance, safety or reliability."
    ]
  };
}
