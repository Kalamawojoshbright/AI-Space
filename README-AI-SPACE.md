# AI Space

**AI Space — Agent Discovery and Evidence Network** is an evidence-first interface for the Open Agentic Web. It helps visitors discover public agentic websites, inspect their published manifests and network definitions, and distinguish declared capabilities from verified behaviour.

## Current product

- **Overview:** a workspace dashboard with direct entry points and clear capability boundaries.
- **Discover:** searchable community directory, network-file filters and task-based candidate matching with visible keyword evidence.
- **Inspection memory:** keeps the latest 10 public inspection reports in browser-local storage and supports reopening, copying and downloading JSON reports.
- **Inspect:** browser-side checks for public manifest readability, network JSON structure, front-agent declarations and peer policy.
- **AI Workspace:** the official Open Agentic Web browser runtime with visitor-controlled model/provider credentials (BYOK).
- **Public agent bridge:** external agentic websites can request public directory and task-matching actions, plus a consent-gated external inspection action. The inspection does not mutate remote data, but contacting an arbitrary website requires visitor approval.
- **Privacy boundary:** The front agent can discover candidates but does not fetch arbitrary third-party sites automatically. Manual inspection requires a visitor-submitted URL; external bridge inspection is consent-gated. Outbound peer networks are not enabled by default.

## Run locally

Requires Node.js 22 or newer.

```sh
bash scripts/build-site.sh
```

The script checks JavaScript syntax, builds and validates the network artifact, and assembles a deployable static website in `_site/`.

For a local preview using the official server:

```sh
node skills/agentify-website/scripts/serve_site.mjs . --port 8080
```

## Cloudflare Pages deployment

Connect this repository to Cloudflare Pages with:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Build command | `bash scripts/build-site.sh` |
| Build output directory | `_site` |
| Root directory | `/` |
| Environment variable | `NODE_VERSION=22` |

GitHub Actions runs nine unit tests, validates the generated agent network, and saves the deployable `_site/` artifact on pushes. Cloudflare's Git integration handles production publishing.

The **Sync Open Agentic Web directory** workflow refreshes the bundled community directory from the official repository daily, committing only when the source changes. The browser also attempts a live fetch and falls back to the bundled copy when needed.

The separate **AI Space public conformance** workflow runs the official Open Agentic Web checker against the live site daily. It can also be started manually with a different public URL from the Actions tab. The report is saved as a workflow artifact. The automated check uses a fresh browser and does not have a visitor's private model key, so its report must be read with that limitation in mind.

## Competition materials

- [90-second demo script](docs/demo-script.md)
- [Architecture and trust boundaries](docs/architecture.md)
- [AI client connection guide](docs/ai-client-connections.md)

## Evidence boundaries

A directory listing is a community submission, not an endorsement. A readable manifest or valid network JSON proves only that the browser could retrieve and structurally parse public files at that moment. Static inspection does **not** execute third-party agents, measure task performance, certify safety, verify publisher identity, or guarantee future availability.

## Competition-readiness work remaining

- Complete and record the official Stage 1 conformance check against the deployed public URL.
- Add safe, consent-based behavioural testing with explicit user approval and bounded execution.
- Add evidence-backed agent profiles and test history.
- Implement multi-agent task planning and coordination only after peer permissions, execution isolation and failure handling are in place.
- Produce a short demonstration showing discovery, inspection, and transparent evidence reporting.
