// AI Space Tool Atlas
// Original capability registry and transparent matching logic.
// Upstream projects are references, not bundled dependencies or endorsements.
// Re-check each repository's current licence, security posture and runtime needs
// before adopting code or connecting a live service.

const TOOLS = [
  {
    id: "mcp-typescript-sdk",
    name: "Official MCP TypeScript SDK",
    repository: "https://github.com/modelcontextprotocol/typescript-sdk",
    purpose: "Official TypeScript client and server libraries for MCP tools, resources, prompts, Streamable HTTP and stdio transports.",
    capabilities: ["mcp", "mcp client", "mcp server", "streamable http", "stdio", "oauth", "protocol validation", "tool discovery"],
    integration: "Use as the protocol reference and build a small isolated compatibility prototype. Compare AI Space's Worker implementation against SDK client/server behavior before considering a runtime migration.",
    constraints: ["The SDK targets Node.js, Bun and Deno; Cloudflare Workers compatibility must be tested separately.", "The upstream LICENSE describes a transition: new contributions and relicensed contributions use Apache-2.0, while some earlier contributions remain MIT; inspect the relevant files before reuse."],
    licenceEvidence: "Upstream LICENSE inspected: mixed MIT/Apache-2.0 transition; new contributions Apache-2.0, some non-relicensed earlier contributions remain MIT.",
    licenceEvidenceUrl: "https://github.com/modelcontextprotocol/typescript-sdk/blob/main/LICENSE",
    adoption: "protocol-reference-first"
  },
  {
    id: "langgraph-js",
    name: "LangGraph.js",
    repository: "https://github.com/langchain-ai/langgraphjs",
    purpose: "Low-level TypeScript framework for stateful agent graphs, durable execution, memory and human-in-the-loop workflows.",
    capabilities: ["agent orchestration", "workflow graph", "stateful agents", "durable execution", "human approval", "memory", "task routing"],
    integration: "Study graph, checkpoint and interrupt patterns; prototype only the mission-run state machine that benefits from durable execution. Keep AI Space's lightweight browser-first runtime until a backend is justified.",
    constraints: ["Requires a JavaScript server/runtime and compatible persistence for durable workflows.", "A framework migration would add dependency and deployment weight to the current static application."],
    licenceEvidence: "Upstream LICENSE inspected: MIT.",
    licenceEvidenceUrl: "https://github.com/langchain-ai/langgraphjs/blob/main/LICENSE",
    adoption: "patterns-first"
  },
  {
    id: "playwright-mcp",
    name: "Microsoft Playwright MCP",
    repository: "https://github.com/microsoft/playwright-mcp",
    purpose: "MCP server for browser automation using Playwright and structured accessibility snapshots.",
    capabilities: ["mcp", "browser automation", "accessibility tree", "web navigation", "form interaction", "browser testing"],
    integration: "Use as a reference for a separately hosted browser specialist and deterministic browser tests; preserve AI Space's explicit consent, same-site navigation and action evidence gates.",
    constraints: ["Requires Node.js 20+ and browser execution infrastructure; it cannot run inside the static site alone.", "Website actions may have external effects and must remain behind explicit user approval."],
    licenceEvidence: "Upstream LICENSE inspected: Apache-2.0.",
    licenceEvidenceUrl: "https://github.com/microsoft/playwright-mcp/blob/main/LICENSE",
    adoption: "isolated-server-prototype"
  },
  {
    id: "agno",
    name: "Agno",
    repository: "https://github.com/agno-agi/agno",
    purpose: "Python agent platform for agents, teams, workflows, scheduled goals and controlled runtime deployment.",
    capabilities: ["multi-agent teams", "agent orchestration", "scheduled tasks", "mcp", "runtime api", "role-based access", "human approval", "observability"],
    integration: "Study its team/runtime boundaries and proactive task patterns; compare the smallest useful ideas against AI Space's mission rooms and permission model rather than adopting the full platform.",
    constraints: ["The core SDK is Python-oriented and needs a server deployment.", "The full platform commonly relies on additional services and infrastructure beyond a low-cost static deployment."],
    licenceEvidence: "Upstream LICENSE inspected: Apache-2.0.",
    licenceEvidenceUrl: "https://github.com/agno-agi/agno/blob/main/LICENSE",
    adoption: "architecture-reference-first"
  },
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
      licenceEvidence: tool.licenceEvidence || "Not yet inspected in this catalogue.",
      licenceEvidenceUrl: tool.licenceEvidenceUrl || null,
      securityStatus: "not-audit-certified",
      adoption: tool.adoption
    })),
    nextChecks: ["Inspect the upstream source and recent maintenance activity.", "Verify the exact licence and attribution obligations.", "Review permissions, dependencies and security issues.", "Prototype in isolation and run AI Space compatibility tests.", "Integrate only behind AI Space's own consent and evidence controls."]
  };
}
