import { getAgentDirectory, inspectAgentSite, recommendAgentsForTask } from "./agent-audit.js";

export function registerActions(actions) {
  actions.register({
    name: "get_agent_directory",
    description: "Read the current public Open Agentic Web contributed-agent directory. Use this when the visitor asks to find or compare agentic websites. Returns names, descriptions, site URLs and published network URLs; a listing is not an endorsement.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", maxLength: 120, description: "Optional words to filter by name or capability. Leave empty to list the directory." } },
      additionalProperties: false
    },
    execute: args => getAgentDirectory(args.query || "")
  });

  actions.register({
    name: "recommend_agents_for_task",
    description: "Find candidate agentic websites for a described task using transparent keyword overlap against their public community descriptions. Returns matched terms and explicit limitations; it does not test or execute the candidates.",
    effect: "read",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: { task: { type: "string", minLength: 3, maxLength: 300, description: "A short description of the task or capability needed." } },
      additionalProperties: false
    },
    execute: args => recommendAgentsForTask(args.task)
  });

  actions.register({
    name: "inspect_agent_site",
    description: "Inspect a public HTTPS agentic website by reading its agent-manifest.json and each declared network JSON file. Reports file accessibility, basic network structure, front-agent declarations and peer policy. This is a static check only: it does not run agents or prove their behaviour, safety or reliability.",
    effect: "read",
    inputSchema: {
      type: "object",
      required: ["url"],
      properties: { url: { type: "string", minLength: 8, maxLength: 500, description: "The public HTTPS website folder URL that contains agent-manifest.json." } },
      additionalProperties: false
    },
    execute: args => inspectAgentSite(args.url)
  });
}