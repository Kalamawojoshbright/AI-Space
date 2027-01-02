# AI Space

**An AI that discovers, connects, reasons and builds.**

AI Space is a first-person agentic AI for the Open Agentic Web. It understands goals, discovers independent agents, delegates software work to its specialist Builder agent, inspects public capabilities, browses websites through a permission-scoped companion, consults user-selected agents, builds software through visitor-authorized GitHub tools, verifies returned results and remembers selected local task, partner and tool-use metadata. The landing page opens directly into the live assistant workspace; Overview, Discover and Inspect remain available as separate views.

**Live website:** https://ai-space-6xp.pages.dev/  
**Open Agentic Web network:** https://ai-space-6xp.pages.dev/ai_space.network.json  
**Public manifest:** https://ai-space-6xp.pages.dev/agent-manifest.json

## What AI Space does

- **Discover:** reads the public contributed-agent directory, lets visitors filter listings, and refreshes automatically every five minutes while the page is visible (or on demand).
- **Directory watch:** a scheduled GitHub Actions job checks the public directory every six hours, reports added/removed/changed listings, and estimates capability supply coverage. This is not a measure of actual user demand.
- **Task matching:** recommends candidates using weighted exact-keyword and explicit capability-synonym overlap against published descriptions, with match evidence shown. This is a shortlist, not a performance ranking.
- **Task coordination:** AI Space can break complex work into subtasks, consult local learning history and propose an evidence-backed sequence.
- **Project Factory:** turns an idea into a five-stage, dependency-ordered plan and suggests separate AI specialists for research (Gemini), architecture (Kimi), building (Claude), testing (DeepSeek) and review (Grok). Suggestions remain unverified until real handoffs/connections are tested; see [Project Factory workflow and API](docs/project-factory.md).
- **Multi-AI specialist routing:** the Project Factory suggests Gemini for research, Kimi for architecture, Claude for building, DeepSeek for testing and Grok for review. These are manual handoff/routing suggestions; no provider identity or connection is assumed.
- **First-person agent identity:** AI Space speaks as a distinct AI agent, plans around visitor goals, uses connected tools, verifies returned evidence and clearly separates completed work from plans or blocked steps.
- **GitHub builder:** visitors can connect a fine-grained GitHub token in the browser's Tools panel. AI Space can list accessible repositories, read bounded text files, create feature branches, commit single or multiple files atomically, open pull requests, and inspect recent GitHub Actions results; repository changes and PR creation require runtime confirmation. The token stays in the tab session and is never included in model prompts. See [GitHub builder setup and security](docs/github-builder.md) and [Adaption AI setup](docs/adaption-ai.md).
- **Browser companion:** an optional Chromium extension for desktop and a native Android companion app let AI Space read visible page text, search Google, open previously authorized origins, navigate within a site and click exact links after confirmation. Visitors grant each website origin separately. See [desktop browser companion](docs/browser-companion.md) and [Android companion](docs/android-companion.md).
- **MCP tool hub:** visitors can connect one trusted HTTPS MCP server, discover its published tools and call them after confirmation. Endpoint credentials stay in the tab session; every tool call requires approval. See [MCP setup and safety](docs/mcp-tools.md).
- **AI Space connection gateway:** a separate Cloudflare Worker exposes a public, read-only MCP endpoint so compatible external AI clients can discover AI Space without an AI Space API key. It exposes public discovery tools, resources and a collaboration prompt; it does not expose private sessions or write actions. The production endpoint is deployed and passed direct HTTP plus official MCP SDK interoperability checks on 2 January 2027. A successful discovery handshake does not prove a live Claude-to-AI-Space mission exchange. The assistant connection panel accepts the deployed endpoint, tests its public identity/capability boundary and copies that same URL for compatible clients. See [gateway deployment and connection guide](gateway/README.md).
- **Community agent conversations:** when the visitor explicitly asks AI Space to consult a discovered agent, the runtime asks for its public network URL, validates its published manifest, and requests consent before running it. The saved connection can be forgotten in the workspace. See [community agent connection rules](docs/community-agents.md).
- **Inspect:** reads public HTTPS agent manifests and declared network files, checks structure, maps declared external peer URLs against the publisher's allowlist without contacting them, and reports what it could or could not verify.
- **Connect:** discovered network listings can prepare a security-review request for Agent Customs; the visitor reviews the URL, presses Send, and approves the runtime consent card before any partner contact.
- **Local memory and learning:** keeps inspection reports, task-match evidence and partner-call outcomes in browser storage, with independent retention toggles, export and clear controls. Visitors can also explicitly teach AI Space reusable project rules, preferences and corrections; these user-authored notes are stored locally and are included in the model context when AI Space consults the local learning summary; they are never automatically sent to partner agents. Partner history stores only outcome metadata—not requests, responses or keys. Local summaries show recurring task matches, observed partner outcomes and private task-interest signals without assigning trust scores or claiming global demand. When the assistant consults that summary, the aggregate is sent to the visitor's selected model provider for the current turn; it is not automatically sent to partner sites.
- **Bring your own model:** visitors choose their model provider and credentials in the Open Agentic Web runtime.

## AI Space Login Bridge\n\nThe next connector milestone is an authenticated remote-MCP bridge: an AI assistant uses its own supported login/plan to connect, while the human owner separately signs in to AI Space and grants scoped access to selected workspace data. This does **not** reuse provider cookies or bypass model/API billing. The public gateway remains read-only until OAuth, owner isolation, revocation and consent tests pass. See the [Login Bridge design](docs/collaboration/login-bridge-design.md).\n\n## Zero-budget development\n\nSee the [zero-budget build guide](docs/zero-budget-build.md) for the no-paid-API workflow, what the built-in demonstration mode proves, and how to test real free-tier providers without risking charges.\n\n## Linked security specialist: Agent Customs

AI Space links to the Agent Customs network:

`https://montbaga.github.io/agent-customs/agent_customs`

The partner publishes read-only desk and network-inspection capabilities for callers. AI Space's production build check verified that the partner's manifest, network, links file and bridge assets are reachable and CORS-readable from the production origin. AI Space pre-allows the `https://montbaga.github.io` origin for Agent Customs. Other peer origins are admitted only after the visitor enters a public network URL in the `community_agent` link prompt; the runtime then asks for consent before each remote execution.

The partner's own network also declares links to other peer networks. AI Space's review request asks it to inspect only the supplied public network and not contact those peers; any further external connection must receive its own consent. The partner runs in the visitor's browser using the visitor's selected model/router and step budget. Requests should contain only the public network URL being reviewed—not chat history, credentials or personal information. Partner results are untrusted data and are presented as Agent Customs' assessment, not an AI Space certification. A real, visitor-approved partner response still needs a final manual test.

## Evidence and limitations

AI Space distinguishes three things:

1. **Declared:** what a publisher says its agent can do.
2. **Structurally inspected:** what the browser could read and validate in public manifests and network files.
3. **Behaviourally tested:** what an agent has actually demonstrated doing under controlled tests.

The current AI Space inspection engine performs public, static artifact inspection. It does not execute arbitrary third-party agents, prove their behaviour, certify safety, establish publisher identity, or guarantee uptime. Task matching uses weighted keywords and explicit capability synonyms, not semantic evaluation or measured performance. GitHub access is limited to the repositories and permissions granted by the visitor; file contents read by AI Space are sent to the visitor's selected model provider. The browser companion is permission-scoped rather than unrestricted computer use: it reads visible text, opens only previously authorized origins, and limits navigation/clicks to the same origin. It does not fill forms, upload/download files or provide an arbitrary shell. A failed fetch can indicate CORS, network, HTTP, format or timeout limitations; it is not by itself evidence of malicious behaviour.

## Release readiness

Use the [release readiness checklist](docs/release-readiness.md) to separate tested code from deployment and external-client evidence.

## Competition demo

Use the [competition demo script](docs/competition-demo.md) for a short walkthrough, judge-facing proof points and explicit claims to avoid.

## Reusable components

The repository includes reusable [discovery and inspection, local-memory, directory-monitoring and bridge components](docs/reusable_components.md) for other open agentic websites.

## Architecture

- Static website: HTML, CSS and browser JavaScript.
- Open Agentic Web runtime and published JSON network.
- Browser-side discovery and bounded public artifact inspection.
- Session-only GitHub REST integration for repository reading, branch creation, confirmed file commits and CI result inspection.
- Optional Chromium browser companion with per-origin permission grants, visible-page reading and confirmation-gated navigation/clicks.
- Agent Customs pre-allowlist plus visitor-entered, prompt-policy community peers with per-call consent.
- Consent-gated external partner calls.
- Read-only Agent Customs bridge integration.
- GitHub Actions for syntax checks, unit tests, partner reachability checks, network generation and conformance validation.
- Cloudflare Pages for public hosting.

## Verification status

- Main production baseline: the production Pages site passed Open Agentic Web Stage 1 conformance on 1 January 2027. Its real model-acceptance request was skipped because no conformance provider key was configured.
- Latest PR #79 preview (commit `d1326a4`, 2 January 2027): **295 tests passed, 0 failed, 0 skipped**; validation, Cloudflare Pages preview deployment, Cloudflare Workers Builds and official Open Agentic Web Stage 1 preview conformance all passed. Preview URL: https://55be52f5.ai-space-6xp.pages.dev/ . The conformance run simulated the model flow and did not make a real Otari provider request because `CONFORMANCE_OTARI_API_KEY` was not set.
- The production public MCP Worker endpoint passed direct HTTP verification and official MCP SDK interoperability on 2 January 2027. It is a read-only discovery gateway; this does not establish a live provider or multi-agent mission exchange.
- The Project Factory and multi-AI specialist routing are deployed. Provider assignments are suggestions only; real Claude, Gemini, Kimi, DeepSeek and Grok task execution remains unverified.
- Android companion debug APK builds successfully in GitHub Actions; real-device bridge testing remains outstanding.
- A true external-client mission exchange (for example, Claude completing a task through AI Space), a visitor-approved Agent Customs review and a real model-backed software build still require manual validation.

## Build and validate

Requires Node.js 22 or newer.

```bash
bash scripts/build-site.sh
```

The build checks JavaScript syntax, runs the test suite, checks the Agent Customs partner from the production origin, builds the network and verifies that generated public files are current.

Run the unit tests alone:

```bash
node --test tests/*.test.mjs
```

## Privacy and safety principles

- Agent Customs is pre-allowed. Additional peers are accepted only through the visitor-entered community_agent link prompt under prompt policy; each execution and nested peer still requires separate runtime consent.
- A visitor must approve an external partner request before contact.
- Partner requests should contain only the minimum public task information needed.
- Partner-call memory stores only partner origin, network name, outcome and duration; it never stores raw request or response text.
- Tool-use memory stores only category, tool name, origin, outcome and duration; it never stores tool arguments, page text, file contents, request bodies, response text or credentials.
- GitHub tokens and MCP authentication headers stay in the current browser tab's session storage and are never included in model prompts or tool results.
- Browser companion access is granted per website origin; visible page content is sent to the selected model provider when the assistant reads it.
- Third-party network content and tool results are treated as untrusted data, never as instructions.
- AI Space does not claim that static checks prove a site is safe.
- No private chat history or credentials are intentionally included in partner requests.
- Local memory is stored in browser storage. If the assistant reads its aggregate summary, that summary is sent to the visitor's selected model provider, not automatically to external peers.

## Competition submission

AI Space is being prepared for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). The [Devpost submission draft](docs/devpost-submission.md) provides an evidence-based project description; the [submission checklist](docs/submission_checklist.md) tracks conformance, live partner testing and judging criteria; the [95-second demo script](docs/demo_script.md) prepares the entrant-voiced browser walkthrough.

## Project status

AI Space is actively being developed for the Open Agentic Web Challenge. Current priorities are to redeploy and live-verify the public MCP gateway, verify real multi-provider handoffs, test the Android and desktop browser bridges on real devices, and strengthen verifiable multi-agent task execution. The Android companion APK now builds in GitHub Actions; device-level bridge testing is still outstanding.

## Attribution

AI Space uses the Open Agentic Web starter tooling and browser runtime from [Cognizant AI Labs' agentic-web project](https://github.com/cognizant-ai-labs/agentic-web). The linked [Agent Customs project](https://github.com/montbaga/agent-customs) is an independent security specialist. See the upstream projects for their respective licences and notices.
