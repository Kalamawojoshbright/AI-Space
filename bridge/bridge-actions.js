import {
  getAgentDirectory,
  inspectAgentSite,
  recommendAgentsForTask
} from "../agent-audit.js";

// These are public, read-only capabilities. They return public directory entries and
// static inspection results; they never expose a visitor's model key or private context.
const PUBLIC_CALLERS = ["*"];

export function registerActions(actions) {
  actions.register({
    name: "get_agent_directory",
    description: "Read the public Open Agentic Web community directory. Returns community-submitted names, descriptions, website URLs and network URLs. Listings are not endorsements.",
    effect: "read",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: {
      type: "object",
      properties: {
        query: {type:"string", maxLength:120}
      },
      additionalProperties: false
    },
    execute: args => getAgentDirectory(args.query || "")
  });

  actions.register({
    name: "recommend_agents_for_task",
    description: "Find possible agentic website candidates for a task using weighted exact-keyword and explicit capability-synonym overlap against public community descriptions. Match evidence is returned; this is not a performance recommendation or endorsement.",
    effect: "read",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        task: {type:"string", minLength:3, maxLength:300}
      },
      additionalProperties: false
    },
    execute: args => recommendAgentsForTask(args.task)
  });

  actions.register({
    name: "inspect_agent_site",
    description: "After visitor confirmation, contact a public HTTPS agentic website to read its public manifest and same-origin network JSON files. This is a read-only inspection of public files, not execution or a safety/performance certification.",
    effect: "write",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: {
      type: "object",
      required: ["url"],
      properties: {
        url: {type:"string", minLength:8, maxLength:500}
      },
      additionalProperties: false
    },
    execute: args => inspectAgentSite(args.url)
  });
}
