import { readFile, writeFile, mkdir, appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { dirname } from "node:path";

export const DIRECTORY_SOURCE = "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md";
export const CATEGORY_KEYWORDS = {
  security: ["security","secure","audit","vulnerability","privacy","threat","prompt injection"],
  coding: ["code","coding","programming","software","debug","repository","developer"],
  research: ["research","analysis","investigate","report","paper","sources"],
  education: ["education","learning","teach","tutor","student","school","lesson"],
  agriculture: ["agriculture","farming","crop","soil","livestock","farmer"],
  media: ["image","photo","design","audio","voice","speech","video","visual"],
  writing: ["writing","draft","content","translate","translation","copywriting"]
};

export function parseDirectoryMarkdown(markdown) {
  const entries = [];
  const rows = String(markdown || "").split(/\r?\n/).filter(line => line.startsWith("|") && !line.includes("---"));
  for (const line of rows) {
    const match = line.match(/^\|\s*(https?:\/\/[^|]+)\|\s*([^|]+)\|\s*(.*?)\|\s*([^|]*)\|\s*\[Link\]\((https?:\/\/[^)]+)\)\s*\|$/i);
    if (!match) continue;
    entries.push({
      siteUrl: match[1].trim(),
      name: match[2].trim(),
      description: match[3].trim(),
      team: match[4].trim(),
      networkUrl: match[5].trim()
    });
  }
  return entries;
}

export function analyzeCapabilityCoverage(entries) {
  const coverage = Object.entries(CATEGORY_KEYWORDS).map(([category, keywords]) => {
    const agents = entries.filter(entry => {
      const text = (entry.name + " " + entry.description).toLowerCase();
      return keywords.some(keyword => text.includes(keyword));
    });
    return {category, agentCount:agents.length, sampleAgents:agents.slice(0,5).map(item => item.name)};
  });
  return coverage.sort((a,b) => b.agentCount - a.agentCount || a.category.localeCompare(b.category));
}

export function compareDirectory(previous, currentEntries) {
  const oldEntries = Array.isArray(previous?.entries) ? previous.entries : [];
  const oldByUrl = new Map(oldEntries.map(item => [item.siteUrl, item]));
  const newByUrl = new Map(currentEntries.map(item => [item.siteUrl, item]));
  const added = currentEntries.filter(item => !oldByUrl.has(item.siteUrl));
  const removed = oldEntries.filter(item => !newByUrl.has(item.siteUrl));
  const updated = [];
  for (const item of currentEntries) {
    const old = oldByUrl.get(item.siteUrl);
    if (!old) continue;
    const fieldsChanged = ["name","description","team","networkUrl"].filter(field => (old[field] || "") !== (item[field] || ""));
    if (fieldsChanged.length) updated.push({
      siteUrl:item.siteUrl,
      name:item.name,
      fieldsChanged
    });
  }
  return {baselineAvailable:oldEntries.length > 0,added,removed,updated};
}

async function fetchDirectory() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(DIRECTORY_SOURCE, {
      headers: {"user-agent":"AI-Space-directory-watch/1.0"},
      redirect:"error",
      signal:controller.signal
    });
    if (!response.ok) throw new Error("Directory source returned HTTP " + response.status);
    const text = await response.text();
    if (text.length > 2_000_000) throw new Error("Directory source exceeded the 2 MB safety limit.");
    const entries = parseDirectoryMarkdown(text);
    if (!entries.length) throw new Error("Directory source contained no parseable agent listings.");
    return {text,entries};
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const cachePath = ".cache/directory-snapshot.json";
  await mkdir(dirname(cachePath), {recursive:true});
  let previous = null;
  try { previous = JSON.parse(await readFile(cachePath,"utf8")); } catch {}
  const {text,entries} = await fetchDirectory();
  const changes = compareDirectory(previous,entries);
  const capabilityCoverage = analyzeCapabilityCoverage(entries);
  const checkedAt = new Date().toISOString();
  const snapshot = {version:1,checkedAt,source:DIRECTORY_SOURCE,entries,capabilityCoverage};
  const report = {
    version:1,
    checkedAt,
    source:DIRECTORY_SOURCE,
    currentAgentCount:entries.length,
    baselineAvailable:changes.baselineAvailable,
    changes:{
      added:changes.added.map(item => ({name:item.name,siteUrl:item.siteUrl,networkUrl:item.networkUrl})),
      removed:changes.removed.map(item => ({name:item.name,siteUrl:item.siteUrl})),
      updated:changes.updated
    },
    capabilityCoverage,
    interpretation:[
      "The directory is publisher-submitted supply, not a measure of user demand.",
      "Capability categories are keyword estimates from public names and descriptions; categories may overlap.",
      "A listing or category match is not evidence of agent quality, safety or performance."
    ]
  };
  await writeFile(cachePath,JSON.stringify(snapshot,null,2)+"\n");
  await writeFile("directory-watch-report.json",JSON.stringify(report,null,2)+"\n");
  const lines = [
    "# Open Agentic Web directory watch",
    "",
    "Checked: " + checkedAt,
    "Current listings: " + entries.length,
    changes.baselineAvailable
      ? "Changes since previous scheduled snapshot: +" + changes.added.length + " added, -" + changes.removed.length + " removed, " + changes.updated.length + " updated."
      : "No previous snapshot was available; this run establishes the baseline.",
    "",
    "## Capability supply coverage",
    "",
    "| Category | Listed agents |",
    "|---|---:|",
    ...capabilityCoverage.map(item => "| " + item.category + " | " + item.agentCount + " |"),
    "",
    "These counts describe listed supply, not user demand or quality."
  ];
  if (changes.added.length) lines.push("", "## New listings", ...changes.added.slice(0,20).map(item => "- [" + item.name + "](" + item.siteUrl + ")"));
  if (changes.updated.length) lines.push("", "## Updated listings", ...changes.updated.slice(0,20).map(item => "- " + item.name + " (" + item.fieldsChanged.join(", ") + ")"));
  if (changes.removed.length) lines.push("", "## Removed listings", ...changes.removed.slice(0,20).map(item => "- " + item.name + " — " + item.siteUrl));
  const summary = lines.join("\n") + "\n";
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,summary);
  process.stdout.write(summary);
  // Keep the fetched source available to CI as an optional debug artifact.
  await writeFile("directory-watch-source.md",text);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    process.stderr.write("Directory watch failed: " + error.message + "\n");
    process.exitCode = 1;
  });
}
