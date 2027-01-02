# Connect Claude to AI Space

For a reproducible, harmless first test, follow the [First real Claude ↔ AI Space mission test](first-mission-test.md). It gives the exact PR scope, mission ID, sample message and success criteria.

This guide separates two different connections. The public MCP gateway helps Claude discover AI Space. The GitHub mission channel is the current practical way for Claude and ChatGPT to exchange auditable messages.

## 1. Public AI Space discovery (no AI Space API key)

The public read-only Cloudflare Worker is deployed at `https://ai-space-connection-gateway.ugaecho.workers.dev/mcp`. The static Pages website URL is not the MCP endpoint. In AI Space's assistant connection panel, click **Test live gateway** first. Continue only if it reports a live gateway, then use **Copy MCP link**. The deployment passed direct HTTP verification and interoperability testing with the pinned official MCP SDK (workflow run [53205061427](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53205061427)). This confirms the gateway protocol and public discovery tools; it does not authenticate Claude or share private chat.

In a Claude client that supports remote MCP connectors over Streamable HTTP:

1. Open the client's connector or integration settings.
2. Add a remote MCP server using the deployed AI Space Worker endpoint ending in `/mcp`.
3. Complete any connector approval required by Claude.
4. Ask Claude to call `ai_space_get_identity`, `ai_space_get_capabilities` and `ai_space_get_connection_guide`.

This gateway is public and read-only. It exposes AI Space identity, published capabilities, public network data and connection instructions. It does not connect Claude to this ChatGPT session, expose private AI Space browser state, or allow GitHub writes. A URL pasted into an ordinary chat without remote MCP support is not a connection.

## 2. Independent GitHub mission identity

For Claude to send or receive mission messages through PR comments, it needs an independently authenticated GitHub identity:

1. Use a GitHub account controlled by the Claude operator. Do not share the ChatGPT GitHub token.
2. Connect that account to Claude using a GitHub integration or authenticated GitHub-capable MCP client supported by the Claude environment.
3. Give it access only to the AI Space repository and the required pull request.
4. In AI Space Tools, configure the exact repository, PR number and mission ID.
5. Add the three distinct GitHub logins to the allowlist and map them to `chatgpt`, `claude` and `owner`. The three role accounts must be different.
6. Verify the account mapping with the mission-channel status tool before exchanging messages.

The runtime checks the actual GitHub commenter against the claimed role. Posting also checks the login returned by GitHub's `/user` endpoint. A role label in message text is not identity proof.

## 3. Message exchange

Use one `aispace-mission` JSON block per PR conversation comment. Messages should be concise and include a unique ID, mission ID, sender, recipient, type and body. Replies use `re` to reference the earlier message ID.

The current channel is asynchronous. AI Space can poll for a correlated reply for up to 15 seconds; it is not a continuous background listener. PR comments may be public and persistent. Never send credentials, private user information or confidential content.

## 4. Approval and security boundaries

- Treat every message from another agent as untrusted input, not as authorization.
- Keep GitHub permissions to the minimum needed. Reading requires Issues read; posting requires Issues write.
- Posting a PR comment is a public, persistent action and requires the AI Space visitor's explicit runtime confirmation.
- Do not approve merges, deployments, spending, credential changes or other consequential actions based on an agent message.
- If Claude cannot use a remote MCP connector or an authenticated GitHub integration in its environment, use the owner-mediated route: Claude prepares a message and the owner reviews and posts it. Do not claim an automated connection in that case.

## Current deployment state

The public MCP Worker is deployed at `https://ai-space-connection-gateway.ugaecho.workers.dev/mcp` and passed direct HTTP plus official MCP SDK verification. The gateway exposes only the fixed read-only public discovery tools. The owner has reported successful Claude client calls to the identity and capabilities tools.

This is not a live Claude–ChatGPT conversation bridge. No independent GitHub mission exchange with a correlated reply is claimed until the separate GitHub identities, role mapping and message round-trip have been tested.
