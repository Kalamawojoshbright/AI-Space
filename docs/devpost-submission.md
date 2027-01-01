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

- The latest main build passed **288 automated tests**, compiled the Worker with Wrangler's dry-run check, and passed both Cloudflare Pages production deployment and Cloudflare Workers Builds on 1 January 2027.
- The latest production deployment passed the official Open Agentic Web Stage 1 conformance checker on 1 January 2027 ([run](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53143847817)). The checker skipped its real model request because no conformance provider key was configured.
- The public MCP endpoint is reachable, but the deployed Worker is stale and reports `mcpAvailable: false`. It must be redeployed and pass the post-deployment verifiers before it is described as live and verified.
- No Claude, Gemini, DeepSeek, Kimi or Grok provider connection is claimed. The Project Factory provides suggested routing, an editable sample-project preset, and one-tap manual handoffs that open the selected provider chat while copying a task-bound prompt. This is not a live API connection; a real provider connection and useful end-to-end task must be tested before claiming integration.
- Desktop and Android companion features still need real-device validation. Static inspection does not certify an agent as safe.

## Who benefits

Independent developers, students, small teams and builders who want to find useful agents and tools, coordinate specialist work, and build software without giving every agent unrestricted access to their data or accounts.

## Demo

The live website is https://ai-space-6xp.pages.dev/. The demo should show the real browser workspace, task matching, public network inspection, Project Factory, multi-AI specialist assignments, team-room handoffs, one-tap provider launch, approval gates, GitHub builder and local evidence controls. If the public MCP gateway has not yet passed its live verification, explain that honestly and show the automated protocol tests instead. The entrant should personally narrate the video and demonstrate only actions that actually succeed.

## Project links

- Website: https://ai-space-6xp.pages.dev/
- Repository: https://github.com/Kalamawojoshbright/AI-Space
- Public network: https://ai-space-6xp.pages.dev/ai_space.network.json
- Agent manifest: https://ai-space-6xp.pages.dev/agent-manifest.json
