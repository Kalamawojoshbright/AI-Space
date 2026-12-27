
function activateView(name, updateHash = true) {
  const allowed = new Set(["overview", "discover", "inspect", "assistant"]);
  const view = allowed.has(name) ? name : "overview";
  document.querySelectorAll("[data-page]").forEach(page => {
    const active = page.dataset.page === view;
    page.hidden = !active;
    page.classList.toggle("active", active);
  });
  document.querySelectorAll("[data-view]").forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  if (updateHash) history.replaceState(null, "", view === "overview" ? location.pathname : "#" + view);
  window.scrollTo({top: 0, behavior: "instant"});
}
document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => activateView(button.dataset.view));
});

document.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener("click", event => {
    const target = link.getAttribute("href").slice(1);
    if (["discover", "inspect", "assistant", "overview"].includes(target)) {
      event.preventDefault();
      activateView(target);
    }
  });
});
window.addEventListener("hashchange", () => activateView(location.hash.slice(1), false));

const initialView = location.hash.replace("#", "");
activateView(initialView || "overview", false);

import { getAgentDirectory, inspectAgentSite } from "./agent-audit.js";

const $ = selector => document.querySelector(selector);
const directoryRoot = $("#directory-results");
const directoryStatus = $("#directory-status");
const directoryCount = $("#directory-count");
let directoryEntries = [];

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let activeDirectoryFilter = "all";
function renderDirectory(entries) {
  directoryRoot.replaceChildren();
  if (!entries.length) {
    const empty = make("div", "directory-empty");
    empty.append(make("strong", "", "No agents match this view"), make("p", "", "Try another search term or switch the listing filter."));
    directoryRoot.append(empty);
    return;
  }
  for (const item of entries.slice(0, 60)) {
    const card = make("article", "agent-card");
    const top = make("div", "agent-card-top");
    const identity = make("div", "agent-identity");
    identity.append(make("span", "agent-monogram", (item.name || "A").trim().slice(0,1).toUpperCase()));
    const titleBlock = make("div", "agent-title-block");
    titleBlock.append(make("h3", "", item.name || "Unnamed agentic website"), make("span", "agent-domain", (() => { try { return new URL(item.siteUrl).hostname; } catch { return item.siteUrl; } })()));
    identity.append(titleBlock);
    const tag = make("span", "tag", "COMMUNITY");
    top.append(identity, tag);
    const description = make("p", "agent-description", item.description || "No description supplied by the publisher.");
    const evidence = make("div", "agent-evidence");
    const webEvidence = make("span", "evidence-chip");
    webEvidence.append(make("span", "evidence-dot"), document.createTextNode("Website listed"));
    evidence.append(webEvidence);
    if (item.networkUrl) evidence.append(make("span", "evidence-chip network-evidence", "◇ Network file linked"));
    else evidence.append(make("span", "evidence-chip muted-chip", "No network link listed"));
    const actions = make("div", "agent-card-actions");
    const inspect = make("button", "button primary agent-inspect", "Inspect agent →");
    inspect.type = "button";
    inspect.addEventListener("click", () => {
      $("#site-url").value = item.siteUrl;
      activateView("inspect");
      $("#inspect-form").requestSubmit();
    });
    const site = make("a", "agent-open-link", "Visit website ↗");
    site.href = item.siteUrl; site.target = "_blank"; site.rel = "noopener noreferrer";
    actions.append(inspect, site);
    card.append(top, description, evidence, actions);
    directoryRoot.append(card);
  }
  if (entries.length > 60) directoryRoot.append(make("p", "muted directory-limit", "Showing the first 60 of " + entries.length + " matches. Refine your search to narrow the results."));
}
function applyDirectoryFilters() {
  const term = $("#directory-search").value.trim().toLowerCase();
  const filtered = directoryEntries.filter(item => {
    const matchesTerm = (item.name + " " + item.description + " " + item.siteUrl).toLowerCase().includes(term);
    const matchesType = activeDirectoryFilter === "all" ||
      (activeDirectoryFilter === "network" && Boolean(item.networkUrl)) ||
      (activeDirectoryFilter === "website" && !item.networkUrl);
    return matchesTerm && matchesType;
  });
  directoryStatus.textContent = "Showing " + Math.min(filtered.length, 60) + " of " + filtered.length + " matching listings.";
  renderDirectory(filtered);
}

async function startDirectory() {
  try {
    const result = await getAgentDirectory();
    directoryEntries = result.entries;
    directoryCount.textContent = result.total + " listed websites";
    const overviewCount = $("#overview-directory-count");
    if (overviewCount) overviewCount.textContent = result.total.toLocaleString() + " agents";
    directoryStatus.textContent = "Loaded from the public Open Agentic Web contributed-agent directory.";
    applyDirectoryFilters();
  } catch (error) {
    directoryCount.textContent = "Directory unavailable";
    directoryStatus.textContent = "Could not load the public directory: " + error.message;
  }
}

$("#directory-search").addEventListener("input", applyDirectoryFilters);
$("#directory-filter").addEventListener("change", event => {
  activeDirectoryFilter = event.target.value;
  applyDirectoryFilters();
});

function renderInspection(result) {
  const root = $("#inspection-result");
  root.replaceChildren();
  const card = make("section", "audit-card");
  const head = make("div", "audit-head");
  const identity = make("div");
  identity.append(make("h3", "", result.brand || result.siteUrl), make("p", "", result.siteUrl));
  head.append(identity, make("span", "audit-status" + (result.status === "PARTIAL" ? " partial" : ""), result.status));
  card.append(head);
  const checks = make("div", "check-list");
  for (const item of result.checks || []) {
    const row = make("div", "check-item");
    row.append(make("span", "check-icon" + (item.ok ? "" : " fail"), item.ok ? "✓" : "×"), make("span", "", item.label + " — " + item.detail));
    checks.append(row);
  }
  card.append(checks);
  if (result.networks?.length) {
    const list = make("div", "network-list");
    list.append(make("h4", "", "Published networks"));
    for (const network of result.networks) {
      const row = make("div", "network-row");
      row.append(make("strong", "", network.name + (network.frontMan ? " · " + network.frontMan : "")));
      row.append(make("small", "", (network.agentCount ?? 0) + " agent definitions · " + (network.frontTools ?? 0) + " front-agent tools · " + network.detail));
      list.append(row);
    }
    card.append(list);
  }
  const limits = make("div", "source-note");
  limits.textContent = (result.limitations || []).join(" ");
  card.append(limits);
  root.append(card);
}

$("#inspect-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#inspect-button");
  const input = $("#site-url");
  button.disabled = true;
  button.textContent = "Inspecting…";
  $("#inspection-result").replaceChildren(make("div", "empty-state", "Reading the public manifest and network files from your browser…"));
  try {
    const result = await inspectAgentSite(input.value);
    renderInspection(result);
  } catch (error) {
    $("#inspection-result").replaceChildren(make("div", "empty-state", "Inspection could not run: " + error.message));
  } finally {
    button.disabled = false;
    button.textContent = "Inspect site →";
  }
});

async function startAssistant() {
  const status = $("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href
    });
    status.textContent = "Browser agent runtime loaded. Choose your LLM provider and key in AI model settings to start chatting.";
    return booted.engine;
  } catch (error) {
    status.textContent = "The AI assistant could not load. The directory and inspection workbench remain available. " + error.message;
    console.error("AI Space runtime failed to start", error);
    return null;
  }
}

startDirectory();
startAssistant();