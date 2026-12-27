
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
\nconst initialView = location.hash.replace("#", "");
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

function renderDirectory(entries) {
  directoryRoot.replaceChildren();
  if (!entries.length) {
    directoryRoot.append(make("p", "muted", "No matching agentic websites were found."));
    return;
  }
  for (const item of entries.slice(0, 60)) {
    const card = make("article", "agent-card");
    const top = make("div", "agent-card-top");
    const title = make("h3", "", item.name || "Unnamed agentic website");
    const tag = make("span", "tag", "PUBLIC LISTING");
    top.append(title, tag);
    const description = make("p", "", item.description || "No description supplied.");
    const domain = make("div", "agent-domain", item.siteUrl);
    const links = make("div", "agent-links");
    const site = make("a", "", "Open website ↗");
    site.href = item.siteUrl; site.target = "_blank"; site.rel = "noopener noreferrer";
    links.append(site);
    if (item.networkUrl) {
      const network = make("a", "", "View network JSON ↗");
      network.href = item.networkUrl; network.target = "_blank"; network.rel = "noopener noreferrer";
      links.append(network);
    }
    card.append(top, description, domain, links);
    directoryRoot.append(card);
  }
  if (entries.length > 60) directoryRoot.append(make("p", "muted", "Showing the first 60 of " + entries.length + " matches. Refine your search to narrow the results."));
}

async function startDirectory() {
  try {
    const result = await getAgentDirectory();
    directoryEntries = result.entries;
    directoryCount.textContent = result.total + " listed websites";
    const overviewCount = $("#overview-directory-count");
    if (overviewCount) overviewCount.textContent = result.total.toLocaleString() + " agents";
    directoryStatus.textContent = "Loaded from the public Open Agentic Web contributed-agent directory.";
    renderDirectory(directoryEntries);
  } catch (error) {
    directoryCount.textContent = "Directory unavailable";
    directoryStatus.textContent = "Could not load the public directory: " + error.message;
  }
}

$("#directory-search").addEventListener("input", event => {
  const term = event.target.value.trim().toLowerCase();
  const matches = directoryEntries.filter(item => (item.name + " " + item.description + " " + item.siteUrl).toLowerCase().includes(term));
  directoryStatus.textContent = "Showing " + Math.min(matches.length, 60) + " of " + matches.length + " matching entries.";
  renderDirectory(matches);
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