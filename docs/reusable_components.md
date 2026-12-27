# Reusable AI Space components

AI Space is intended to be more than a single hosted demo. The repository contains small components other builders can reuse in their own agentic websites.

## 1. Public agent directory and static inspector

File: `agent-audit.js`

Exports:

- `getAgentDirectory(query?)` — reads the public Open Agentic Web contributed-agent directory. It prefers the live upstream Markdown and falls back to the bundled directory snapshot.
- `recommendAgentsForTask(task)` — ranks directory candidates using weighted exact keyword matches and explicit capability-synonym groups. It returns the matched terms and match evidence.
- `inspectAgentSite(url)` — reads a public HTTPS site's `agent-manifest.json` and declared network files, validates their structure, and reports declared external peer references against the manifest's peer policy.

Example:

```js
import {
  getAgentDirectory,
  recommendAgentsForTask,
  inspectAgentSite
} from "./agent-audit.js";

const directory = await getAgentDirectory("security");
const shortlist = await recommendAgentsForTask("review an agent network");
const report = await inspectAgentSite("https://example.org/");
```

The inspector is intentionally static. It does not execute third-party agents, prove their behaviour, certify safety, or guarantee availability. It uses bounded reads, HTTPS-only URLs, omitted credentials, redirect rejection and local/private-address checks. Peer URLs are reported, not contacted.

## 2. Internal two-agent architecture

The network contains two internal agents. `ai_space_guide` is the goal-oriented front agent. It discovers agents, plans work and delegates bounded software implementation tasks to `ai_space_builder`. The Builder has its own tool permissions and specializes in repository inspection, feature-branch changes and CI verification. The front agent checks returned commit and workflow evidence before reporting completion.

This internal delegation is separate from external peer connections: Agent Customs and visitor-selected community agents still require the runtime's external consent flow.

## 3. User-controlled local memory

File: `memory-store.js`

Exports:

- `readMemory()`
- `getMemorySummary()`
- `rememberTaskMatch(task, result)`
- `rememberPartnerCall(traceMetadata)`
- `rememberToolCall(toolMetadata)`
- `setMemoryPreference(name, enabled)`
- `clearMemory()`

The store keeps bounded task-match, partner-outcome and tool-use history in browser localStorage. Partner and tool records contain only category/tool name, origin, outcome and duration—not arguments, page text, raw requests, responses, chat history or model keys. The summary aggregates recurring candidates, observed partner outcomes, tool usage and local task-interest signals. It does not generate a trust score.

If an assistant calls the local-summary action, its aggregate result is passed to the visitor's selected model provider for that turn. It is not automatically sent to external peers.

## 4. Browser companion

Files: `browser-tools.js`, `browser-extension/` and `android-companion/`

The browser-side action module bridges AI Space to an optional Chromium Manifest V3 extension or the origin-restricted Android WebMessageListener bridge. The extension accepts messages only from the production AI Space origin and requires the visitor to grant each website origin separately. It can read visible page text and links, open previously authorized pages, search Google after Google is authorized, navigate within the same origin and click exact same-origin links after runtime confirmation.

It does not read cookies, passwords, form values or local storage; it does not fill forms, upload/download files or execute model-supplied JavaScript. Page text is sent to the selected model provider when read. See [desktop browser companion setup](browser-companion.md) and [Android companion setup](android-companion.md).

## 5. GitHub software builder

File: `github-tools.js`

The GitHub integration uses the visitor's fine-grained token stored in the current browser tab's session storage. It can list repositories and file trees, read bounded text files, create feature branches, commit single or multiple files to a feature branch after confirmation, and inspect recent GitHub Actions runs. It blocks common secret-bearing file paths and never returns the token as a tool result. Repository names and file contents read by the assistant are sent to the selected model provider. See [GitHub builder setup](github-builder.md).

## 6. Generic MCP tool hub

File: `mcp-tools.js`

The MCP connector uses the runtime's Streamable HTTP MCP client to initialize one visitor-selected HTTPS server, discover its tool schemas, and call tools by name. It blocks local/private endpoints and redirects, keeps optional auth headers in session storage, and requires visitor confirmation for every tool call. See [MCP setup](mcp-tools.md).

## 7. Visitor-directed community peers

File: `skills/agentify-website/runtime/peer-policy.js`

The helper permits a new peer origin only when the visitor has just entered an exact HTTPS origin through the runtime link prompt and the network uses prompt mode. The runtime then adds that origin to its in-memory peer allowlist; the normal consent card still gates remote execution. Previously saved visitor links may be reused after reload, but each remote call still requires consent. Closed-policy networks remain closed.

## 8. Scheduled directory monitor

File: `scripts/watch-directory.mjs`

Reusable exports:

- `parseDirectoryMarkdown(markdown)`
- `compareDirectory(previous, currentEntries)`
- `analyzeCapabilityCoverage(entries)`

Run it with:

```bash
node scripts/watch-directory.mjs
```

It fetches the public contributed-agent directory, compares it with a previous snapshot, and writes `directory-watch-report.json`. The scheduled GitHub Actions workflow runs every six hours, keeps the prior snapshot in an Actions cache, and publishes the report as a downloadable workflow artifact.

Capability counts describe publisher-submitted supply. They are not user-demand measurements, quality rankings or safety assessments.

## 9. Public bridge actions

File: `bridge/bridge-actions.js`

The bridge shares these actions with external agentic websites:

- `get_agent_directory`
- `recommend_agents_for_task`
- `inspect_agent_site`

Directory and matching actions are reads. Inspection contacts a third-party public website and is marked as a consent-requiring action by the runtime. The bridge returns public information only; it never exposes the visitor's model key or local memory.

## Licence and attribution

The repository carries the upstream Apache License 2.0 notice. Preserve the existing licence and attribution notices when reusing or modifying files. AI Space uses the Open Agentic Web runtime and starter tooling; see the upstream [agentic-web repository](https://github.com/cognizant-ai-labs/agentic-web) and its notices for the framework components.
