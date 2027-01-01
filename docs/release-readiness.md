# AI Space release readiness checklist

This checklist separates code readiness from live-service and external-client proof. A passing unit suite does not prove that a Cloudflare Worker is deployed or that Claude/Gemini has connected.

## 1. Code integration

- [ ] Review the stacked draft pull requests in dependency order; do not merge a child before its base.
- [ ] Confirm the latest production build and regression suite pass on the final integration head.
- [ ] Review the changed-file list and workflow logs; resolve warnings and failed checks.
- [ ] Keep the public manifest, network JSON, gateway tools and README consistent.

## 2. Deploy the public MCP gateway

- [ ] Add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as repository secrets. Do not paste either secret into chat, source files or workflow inputs.
- [ ] Run **Actions → Deploy AI Space public MCP gateway** and type **DEPLOY**.
- [ ] Copy the exact Worker URL from the deployment log and append /mcp.
- [ ] Run **Actions → Verify AI Space public MCP gateway**, paste that exact HTTPS endpoint and type **VERIFY**.
- [ ] Open the AI Space website, paste the same endpoint into the assistant connection panel and press **Test live gateway**.

A successful gateway check proves public MCP negotiation, published discovery tools and the declared read-only boundary. It does not prove an external AI provider is connected or authenticated.

## 3. Verify an external AI client

- [ ] Add the Worker /mcp URL to a compatible remote MCP client, such as Claude where the account/client supports custom remote MCP servers.
- [ ] From that client, list tools and call the identity/capabilities tools.
- [ ] Record the client name/version, negotiated protocol version, tool-call result and date as evidence.
- [ ] Do not claim Claude, Gemini, Kimi, DeepSeek or Grok is connected until that exact client test succeeds.
- [ ] Remember that model execution still uses each provider's own account, authentication and usage limits. AI Space does not bypass API requirements or provider controls.

## 4. Verify the collaboration channel

- [ ] Configure distinct GitHub accounts for the owner and each external agent role.
- [ ] Confirm the configured repository and PR are the intended mission channel.
- [ ] Test with a non-sensitive task and approve the posting action explicitly.
- [ ] Verify the reply is from the mapped GitHub account and references the correct parent message.
- [ ] Confirm duplicate IDs, wrong-direction replies and histories beyond 100 comments are rejected.
- [ ] Never post credentials, private chat history, personal contact details or sensitive project data in public PR comments.

## 5. Phone and competition demo

- [ ] Open the deployed site in Android Chrome and verify the chat-first landing, endpoint field, **Test live gateway** button and status text.
- [ ] Test Discover, Inspect, a Team Room, specialist handoff, evaluation and JSON backup/restore.
- [ ] Check the page remains usable on a narrow screen and that status/error messages are readable.
- [ ] Follow the competition demo script.
- [ ] Update the submission with only verified deployment/client evidence. Keep declared capabilities, structural checks and behavioural tests clearly separate.

## Current boundary

The public discovery gateway is designed to be read-only. Private browser state, private chat and GitHub write access are not exposed through it. The GitHub mission channel is a separate, approval-gated collaboration path. Until the deployment and external-client checks above pass, describe those steps as pending rather than completed.
