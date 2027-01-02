# AI Space — Open Agentic Web Challenge submission draft

> **One-line pitch:** AI Space is an open agentic workspace that helps people discover independent AI agents, inspect what they publish, coordinate permission-gated collaboration, and build software with evidence—not guesswork.

## The problem

AI agents are becoming easier to create, but harder to discover and work with responsibly. A directory entry or capability claim does not show whether an agent is suitable for a task. Connecting agents can also expose private context or trigger actions without a clear approval boundary. Meanwhile, useful tools and specialist agents are scattered across projects and protocols.

## Our solution

AI Space brings discovery, inspection, task coordination and software building into one chat-first workspace. It treats agent descriptions as claims to inspect, not proof of capability. People can find candidate agents, compare their declared skills against a task, inspect public network files, and decide whether to contact a selected peer. External actions require consent, and the workspace distinguishes planned, attempted, blocked and verified work.

## What it can do

- **Discover agents:** read the public Open Agentic Web directory, filter candidates and refresh listings.
- **Match a task:** recommend agents using visible capability evidence from their published descriptions. Matches are shortlists, not performance rankings.
- **Inspect public networks:** read manifests and network files, validate structure and report what could and could not be checked.
- **Coordinate work:** turn a goal into dependent mission steps, prepare specialist handoffs and manage team-room tasks.
- **Create projects:** the Project Factory converts an idea into Discover, Design, Build, Verify and Review/Release stages, then creates a local specialist team room with dependency and evidence gates.
- **Route multiple AI specialists:** suggests Gemini for research, Kimi for architecture, Claude for implementation, DeepSeek for testing and Grok for independent review. Provider names are routing suggestions, not active connections; tasks can be handed off manually and returned work must be reviewed.
- **Build with GitHub:** with a visitor-provided, fine-grained token, inspect permitted repositories, create feature branches and commit approved changes; the token stays in the browser session and is not placed in model prompts.
- **Use approved tools:** connect a trusted MCP server, inspect tool schemas and require confirmation before calls.
- **Browse with boundaries:** optional desktop and Android companions support permission-scoped page reading and navigation.
- **Learn locally:** retain user-controlled task, match and partner-outcome metadata with export and clear controls.
- **Expose an open connection surface:** a separate read-only MCP Worker is implemented for compatible clients to discover public AI Space identity, capabilities and network information.

## What makes it different

AI Space is designed around an evidence ladder:

1. **Declared:** what an agent says it can do.
2. **Inspected:** what its public artifacts structurally show.
3. **Tested:** what it has actually demonstrated in a controlled task.

The interface and records keep these states separate. A keyword match is not a benchmark, a manifest is not an identity proof, and a successful protocol handshake is not proof that a third-party model is connected. Human approval is required before external partner calls, tool calls and GitHub writes.

## Technology

AI Space uses the Open Agentic Web browser runtime, a public JSON agent manifest and network, browser-side JavaScript, local task and evidence stores, GitHub Actions, optional Android/Chromium companions, and a Cloudflare Pages deployment. Its public connection gateway is a separate Cloudflare Worker using MCP Streamable HTTP. The repository includes automated tests and a pinned official MCP SDK interoperability check.

## Verification and current limitations

- The latest PR preview (commit `d1326a4`, 2 January 2027) passed the official Open Agentic Web Stage 1 conformance checker. The report confirms the public manifest, links and network files load successfully and the tested page behaviours meet Stage 1 criteria.
- The latest PR revision passed 295 automated unit and integration tests, validation, Cloudflare Pages preview deployment, and Cloudflare Workers Builds.
- Cloudflare Workers Builds also passed for commit `1035200`; the previous missing Wrangler `previews` configuration has been fixed.
- The public read-only MCP Worker at `https://ai-space-connection-gateway.ugaecho.workers.dev/mcp` was deployed and passed both direct HTTP verification and interoperability testing with the pinned official MCP SDK (deployment workflow run [53205061427](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53205061427)). This exposes public identity, capability and connection-guide tools only; it does not expose private workspace data or GitHub write access.
- The Stage 1 conformance run on the latest preview skipped its real Otari model request because `CONFORMANCE_OTARI_API_KEY` was not configured. Preview: https://55be52f5.ai-space-6xp.pages.dev/ . Therefore the report does **not** prove that a live model accepted a request.
- The owner has reported successful Claude MCP calls to the public identity and capability tools. This demonstrates public discovery in that client, not a live Claude–ChatGPT mission exchange or an active provider connection inside the workspace.
- No Claude, Gemini, DeepSeek, Kimi or Grok model-provider integration is claimed as live. Project Factory routing suggestions and manual handoffs are not equivalent to provider API connections. Returned work must be independently reviewed.
- Desktop and Android companion features still need real-device validation. Static inspection does not certify an agent as safe.


## Who benefits

Independent developers, students, small teams and builders who want to find useful agents and tools, coordinate specialist work, and build software without giving every agent unrestricted access to their data or accounts.

## Demo

The production website is https://ai-space-6xp.pages.dev/; the latest verified PR preview is https://55be52f5.ai-space-6xp.pages.dev/. The public MCP gateway has passed direct HTTP and official MCP SDK verification. The demo should show the real browser workspace, task matching, public network inspection, Project Factory, multi-AI specialist assignments, team-room handoffs, one-tap provider launch, approval gates, GitHub builder and local evidence controls. Be explicit that a provider-backed mission exchange and a real Otari conformance request are not yet verified. The entrant should personally narrate the video and demonstrate only actions that actually succeed.

## Project links

- Website: https://ai-space-6xp.pages.dev/
- Repository: https://github.com/Kalamawojoshbright/AI-Space
- Public network: https://ai-space-6xp.pages.dev/ai_space.network.json
- Agent manifest: https://ai-space-6xp.pages.dev/agent-manifest.json
