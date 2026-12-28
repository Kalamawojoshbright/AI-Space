# AI Space Connection Gateway

A separate Cloudflare Worker exposing a **public, read-only MCP endpoint** at `/mcp`. It lets MCP-capable AI clients discover AI Space without an AI Space API key.

## What it currently does

- MCP JSON-RPC endpoint with `initialize`, `ping`, `tools/list`, `tools/call`, `resources/list` and `resources/read`.
- Public tools: `ai_space_get_identity`, `ai_space_get_capabilities`, and `ai_space_get_network`.
- Reads only the published static AI Space manifest and network definition.
- Does not accept arbitrary fetch URLs, expose private browser data, read local memory, or run write-capable actions.
- No shared API key is embedded in the website or worker.

## Deploy

1. Install Wrangler and authenticate to the Cloudflare account that will host this Worker.
2. From this directory run `npx wrangler deploy`.
3. Set `AI_SPACE_SITE_URL` to the canonical public AI Space Pages origin if it differs from the configured default.
4. Verify `https://<worker-host>/mcp` with an MCP client using the `2025-11-25` protocol revision.

Deployment requires access to the Cloudflare account. This repository change alone does not publish the Worker.

## Connect another AI

Use the deployed URL ending in `/mcp` in an AI product that supports remote MCP servers. The host AI product may require its own account-level connector setup or approval. Pasting a URL into a plain chat that cannot invoke MCP tools does not create a live connection.

## Security boundary

This first gateway is deliberately read-only and public. It does not provide a way to run AI Space as a hosted model, access a user's browser session, or perform GitHub writes. A later authenticated pairing flow is required before exposing visitor-specific tools or state-changing operations. Keep the Worker public surface read-only until that authorization system exists.
