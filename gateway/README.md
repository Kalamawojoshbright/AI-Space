# AI Space Connection Gateway

This directory contains the Cloudflare Worker source for a public, read-only MCP Streamable HTTP endpoint at `/mcp`. It is separate from the static website and must be deployed to a Worker before compatible AI clients can use the current implementation.

## Current deployment status

As of 2 January 2027, the production Worker URL `https://ai-space-connection-gateway.ugaecho.workers.dev/mcp` has been redeployed. The direct HTTP verifier and pinned official MCP SDK interoperability check both passed after deployment. This verifies the deployed public read-only discovery gateway and protocol contract only. The OAuth Login Bridge and private workspace tools are implemented in PR #79 but are not deployed: the production Worker has no D1 binding or GitHub OAuth secret yet.

The deployment workflow now runs the direct HTTP verifier and the pinned official MCP SDK verifier immediately after a manually confirmed deployment. It requires the Cloudflare credentials already described below; adding this automation does not deploy anything by itself.

## Public MCP surface

The gateway's anonymous public surface currently implements:

- JSON-RPC methods: `initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `prompts/list` and `prompts/get`.
- Four read-only tools: `ai_space_get_identity`, `ai_space_get_capabilities`, `ai_space_get_network` and `ai_space_get_connection_guide`.
- Three public resources: `aispace://identity`, `aispace://manifest` and `aispace://network`.
- One reusable prompt: `collaborate_with_ai_space`.

## Authenticated Login Bridge (development branch)

PR #79 adds an OAuth 2.1 Authorization Code + PKCE server and owner workspace controls. These routes are in source but remain unavailable in production until a free D1 database is bound, its migration is applied, the GitHub OAuth App is configured as Worker variables/secrets, and the Worker is deployed:

- OAuth discovery: `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server`.
- Public-client registration, owner GitHub login, scope consent, 15-minute resource-bound opaque bearer tokens, rotating 30-day refresh tokens with reuse detection, and token revocation.
- Owner management page at `/auth/manage` for creating private projects, explicitly sharing selected projects, reviewing assistant proposals, and revoking assistants.
- Authenticated MCP tools, advertised only when `LOGIN_BRIDGE_DB` is bound: `ai_space_get_my_workspace_summary`, `ai_space_list_my_tasks`, and `ai_space_propose_task`.
- Workspace reads are owner-filtered and limited to projects with visibility `shared_with_connected_agents`. Task proposals remain `proposed` until the owner approves them. Approval does not execute code or trigger external actions.

The public tools remain usable without an AI Space API key. Private workspace access uses the owner's GitHub sign-in and per-assistant OAuth consent; the assistant continues to use its own account/model plan. It does not borrow provider API keys or bypass provider limits.
- Reads only the published static AI Space manifest and network definition from the configured Pages origin. The Worker dynamically overlays its own live MCP endpoint in its identity and manifest responses. The static Pages `agent-manifest.json` remains a conservative source artifact with `agent_mcp.available: false`; use the live Worker's identity/capabilities responses as the authoritative gateway status.
- Requires JSON POST requests with both `application/json` and `text/event-stream` in the client's `Accept` header.
- Negotiates the supported MCP protocol version during `initialize` and requires the negotiated `mcp-protocol-version` header on subsequent requests.
- Rejects unexpected arguments to the fixed public discovery tools; callers cannot supply URLs or arbitrary fetch targets.

The anonymous public surface does not execute AI Space's private model or access visitor memory or credentials. The authenticated workspace tools do not access private browser sessions, provider credentials or chat transcripts. The endpoint does not create a connection merely because its URL is pasted into an ordinary chat; the client must support remote MCP Streamable HTTP.

## Deploy to Cloudflare Workers

Deployment is a one-time action by someone with access to the target Cloudflare account:

1. Install Node.js and Wrangler, then authenticate with `npx wrangler login`.
2. From the repository root, run `npx wrangler deploy --config gateway/wrangler.toml`.
3. Wrangler prints the Worker URL. The MCP endpoint is that URL plus `/mcp`.
4. If the website moves, update `AI_SPACE_SITE_URL` in `gateway/wrangler.toml` to the canonical HTTPS Pages origin and deploy again.

The repository contains the Worker source and deployment configuration; a Git commit does not itself deploy the Worker. Do not publish a URL as live until deployment and a real MCP client handshake have both been verified.

## Connect another AI

In an AI client that supports remote MCP servers over Streamable HTTP, add the deployed endpoint ending in `/mcp`. The client may require its own account sign-in or connector approval. No AI Space API key is required for the public read-only tools.

The connection guide is also available through `ai_space_get_connection_guide` and the `collaborate_with_ai_space` prompt. Provider-specific setup notes are published at `/docs/ai-client-connections.md`.

## Security boundary

The anonymous discovery surface is public and read-only. Visitor-specific workspace tools require the Login Bridge, an authenticated owner session, exact client registration, resource-bound tokens and explicit scopes. The current private tools are limited to shared project reads and draft task proposals; no GitHub writes, publishing, external actions or autonomous task execution are exposed.

The worker rejects insecure/local browser origins, IPv4 loopback/private/link-local/shared ranges, non-global IPv6 origins and local hostnames, as well as origins outside the exact configured allowlist (`ALLOWED_ORIGINS`, the Worker origin and the configured site origin). It bounds streamed request and fetched-asset bodies, restricts fetched assets to the configured AI Space origin, and does not accept caller-supplied fetch URLs. Origin checks are a browser CORS boundary, **not authentication**: requests without an `Origin` header can still reach the public read-only endpoint. Keep the public surface read-only until a separately reviewed authentication and authorization design is implemented. The identity and connection guide advertise the Worker's own `/mcp` URL, not the static website URL.

For the Login Bridge setup and deployment prerequisites, see [login-bridge-owner-setup](../docs/collaboration/login-bridge-owner-setup.md). For the asynchronous GitHub PR-comment mission-channel MVP, see [collaboration/README](../docs/collaboration/README.md). The mission channel is separate from these MCP tools.

## Automated protocol tests

From the repository root, run:

```bash
node --test tests/gateway-worker.test.mjs
```

The tests exercise protocol negotiation, the fixed read-only tool list, argument rejection, connection-guide trust boundaries, resource reads, origin allowlisting, HTTP method/content negotiation, request-size bounds and CORS preflight. They use a local mocked asset fetch; they do not replace a live Cloudflare deployment test or a real Claude/Gemini MCP client handshake.


## Verify a deployed gateway

After deployment, run the real-network verifier from the repository root:

```bash
node scripts/check-mcp-gateway.mjs https://YOUR-WORKER-HOST/mcp
```

It performs an actual HTTPS MCP initialization and protocol-version negotiation, sends the initialized notification, lists the exact public tools and resources, calls the connection guide, and reads the public manifest. It exits non-zero on a failed check and prints a concise verification report on success. It never sends credentials or performs write actions. The URL must be the deployed Worker endpoint ending in `/mcp`; do not substitute the Pages website URL. Automated tests use a mocked transport and do not count as live verification.

### Optional GitHub Actions deployment

The repository also includes a manually gated workflow at **Actions → Deploy AI Space public MCP gateway**.

1. Add repository secrets named `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
2. The API token should have only the Cloudflare Workers Scripts edit permission needed for this account.
3. Open the workflow, choose **Run workflow**, and type exactly `DEPLOY` in the confirmation field.
4. Review the workflow log for the deployed Worker URL, then append `/mcp` and verify a real MCP handshake before sharing the endpoint.

The workflow runs the site's build and tests before deploying. It does not run on ordinary pushes or pull requests. Do not add credentials to source files, chat messages or the public manifest. Creating this workflow does not deploy anything; a maintainer must explicitly trigger it.


## Run a live check without redeploying

Use **Actions → Verify AI Space public MCP gateway → Run workflow**, paste the exact HTTPS Worker URL ending in `/mcp` from the deployment log, and type `VERIFY`. This manually runs the real-network verifier against that endpoint. It sends no credentials and calls only the public read-only discovery surface. A passing check confirms MCP protocol negotiation and public resources/tools; it does not prove Claude/Gemini identity, private pairing or write-capable collaboration. If the Worker is not deployed or the endpoint has changed, the check fails with the exact verification stage.


The AI Space connection panel also has a **Test live gateway** control. It performs a real read-only MCP handshake from the browser, checks the published tool list and verifies the gateway identity/capability boundary. A passing result confirms the public discovery gateway only; it does not authenticate Claude/Gemini or expose private chat.
