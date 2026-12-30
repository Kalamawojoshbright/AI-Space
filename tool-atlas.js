// AI Space Tool Atlas
// Original capability registry and transparent matching logic.
// Upstream projects are references, not bundled dependencies or endorsements.
// Re-check each repository's current licence, security posture and runtime needs
// before adopting code or connecting a live service.

const TOOLS = [
  {
    id: "fastmcp",
    name: "FastMCP",
    repository: "https://github.com/jlowin/fastmcp",
    purpose: "Build and expose Model Context Protocol servers and tools.",
    capabilities: ["mcp", "tool server", "tool discovery", "agent connections", "protocol integration"],
    integration: "Use as a reference or optional server-side adapter for MCP-compatible tools.",
    constraints: ["Requires a compatible runtime and deployment target.", "A public MCP endpoint still needs authentication and permission design."],
    adoption: "evaluate-before-use"
  },
  {
    id: "browser-use",
    name: "Browser Use",
    repository: "https://github.com/browser-use/browser-use",
    purpose: "Let an agent interact with websites through a controlled browser.",
    capabilities: ["browser automation", "website navigation", "web research", "form interaction", "page extraction"],
    integration: "Study its browser-control approach; keep AI Space's own permission gates, action log and browser adapter.",
    constraints: ["Browser execution needs compute and a browser runtime.", "Website actions can have external effects and require explicit user consent."],
    adoption: "evaluate-before-use"
  },
  {
    id: "activepieces",
    name: "Activepieces",
    repository: "https://github.com/activepieces/activepieces",
    purpose: "Automate workflows across services through reusable integrations.",
    capabilities: ["workflow automation", "service integrations", "triggers", "mcp", "task automation"],
    integration: "Consider an optional connector for heavier workflows; do not make it a required dependency of the lightweight static app.",
    constraints: ["Self-hosting has infrastructure and maintenance costs.", "Connected services may require accounts, scopes or paid plans."],
    adoption: "evaluate-before-use"
  },
  {
    id: "langgraph",
    name: "LangGraph",
    repository: "https://github.com/langchain-ai/langgraph",
    purpose: "Model multi-step, stateful agent workflows.",
    capabilities: ["agent orchestration", "workflow state", "task routing", "retries", "human approval"],
    integration: "Use design patterns selectively; retain AI Space's own mission protocol and evidence records.",
    constraints: ["A full runtime may be heavier than the current browser-first architecture.", "Persistent execution needs a backend or durable state service."],
    adoption: "evaluate-before-use"
  }
];

function normalize(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9+.#\s-]/g, " ").replace(/\s+/g, " ").trim();
}

function tokens(value) {
  return [...new Set(normalize(value).split(" ").filter(word => word.length > 2))];
}

export function getOpenToolCatalog(query = "") {
  const term = normalize(query);
  const entries = TOOLS.filter(tool => {
    if (!term) return true;
    const haystack = normalize([
      tool.name, tool.purpose, tool.repository, ...tool.capabilities,
      tool.integration, ...tool.constraints
    ].join(" "));
    return haystack.includes(term) || tokens(term).some(token => haystack.includes(token));
  });
  return {
    name: "AI Space Tool Atlas",
    version: 1,
    matching: "case-insensitive capability and project keyword search",
    total: TOOLS.length,
    matched: entries.length,
    licencePolicy: "Licence is not certified by this catalogue. Verify the current upstream LICENSE and obligations before copying, modifying or redistributing code.",
    entries: entries.map(tool => ({ ...tool, licenceStatus: "not-yet-verified", securityStatus: "not-audit-certified" }))
  };
}

export function recommendOpenTools(task) {
  const queryTokens = tokens(task);
  if (queryTokens.length === 0) {
    return { recommendations: [], message: "Describe the task with at least one capability keyword." };
  }
  const ranked = TOOLS.map(tool => {
    const searchable = normalize([
      tool.name, tool.purpose, ...tool.capabilities, tool.integration
    ].join(" "));
    const matchedTerms = queryTokens.filter(token => searchable.includes(token));
    return { tool, matchedTerms, score: matchedTerms.length };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, 5);
  return {
    task: String(task).trim().slice(0, 300),
    method: "transparent keyword overlap; not a benchmark or quality score",
    recommendations: ranked.map(({ tool, matchedTerms }) => ({
      id: tool.id,
      name: tool.name,
      repository: tool.repository,
      purpose: tool.purpose,
      matchedTerms,
      integration: tool.integration,
      constraints: [...tool.constraints],
      licenceStatus: "not-yet-verified",
      securityStatus: "not-audit-certified",
      adoption: tool.adoption
    })),
    nextChecks: ["Inspect the upstream source and recent maintenance activity.", "Verify the exact licence and attribution obligations.", "Review permissions, dependencies and security issues.", "Prototype in isolation and run AI Space compatibility tests.", "Integrate only behind AI Space's own consent and evidence controls."]
  };
}
