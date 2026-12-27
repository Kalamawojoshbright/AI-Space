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

## 2. User-controlled local memory

File: `memory-store.js`

Exports:

- `readMemory()`
- `getMemorySummary()`
- `rememberTaskMatch(task, result)`
- `rememberPartnerCall(traceMetadata)`
- `setMemoryPreference(name, enabled)`
- `clearMemory()`

The store keeps bounded task-match and partner-outcome history in browser localStorage. Partner records contain only origin, network name, outcome and duration—not raw requests, responses, chat history or model keys. The summary aggregates recurring candidates, observed partner outcomes and local task-interest signals. It does not generate a trust score.

If an assistant calls the local-summary action, its aggregate result is passed to the visitor's selected model provider for that turn. It is not automatically sent to external peers.

## 3. Scheduled directory monitor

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

## 4. Public bridge actions

File: `bridge/bridge-actions.js`

The bridge shares these actions with external agentic websites:

- `get_agent_directory`
- `recommend_agents_for_task`
- `inspect_agent_site`

Directory and matching actions are reads. Inspection contacts a third-party public website and is marked as a consent-requiring action by the runtime. The bridge returns public information only; it never exposes the visitor's model key or local memory.

## Licence and attribution

The repository carries the upstream Apache License 2.0 notice. Preserve the existing licence and attribution notices when reusing or modifying files. AI Space uses the Open Agentic Web runtime and starter tooling; see the upstream [agentic-web repository](https://github.com/cognizant-ai-labs/agentic-web) and its notices for the framework components.
