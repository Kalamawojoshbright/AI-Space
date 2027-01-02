# Connecting AI clients to AI Space

This guide describes provider capabilities checked on 31 December 2026. Provider features and regional availability can change; follow the official documentation linked below.

## Before connecting

After the AI Space MCP Worker is deployed, use its exact HTTPS endpoint ending in `/mcp`. The deployed production gateway currently needs no AI Space API key and exposes four read-only discovery tools. The OAuth Login Bridge and private workspace tools are implemented in PR #79 but are not deployed yet; production does not currently offer authenticated workspace access. The bridge does not run another provider's model, share private chats, or grant GitHub/browser access.

A provider account or subscription may still be required. The connection uses internet data, and it does not bypass provider authentication, regional restrictions, rate limits or usage quotas.

## Verify a deployed gateway

Do not give an AI client a guessed Worker URL. First deploy the public read-only Worker
using the manually gated **Deploy AI Space public MCP gateway** workflow. Copy the exact
HTTPS URL ending in `/mcp` from its deployment output.

Then run **Verify AI Space public MCP gateway** from GitHub Actions. Enter that exact
endpoint and type `VERIFY`. The workflow checks the endpoint twice:

- A direct HTTP verifier checks the negotiated protocol version, fixed read-only tools,
  public resources, manifest endpoint and declared limitations.
- The official MCP TypeScript SDK client (`@modelcontextprotocol/sdk@1.32.3`) performs
  a real client handshake and calls the same tools, resources and collaboration prompt.

A successful SDK test is evidence that the deployed server interoperates with that SDK
version. It does not prove that Claude or another provider has connected, authenticated
a user, or performed useful work. Test the chosen provider separately after adding the
endpoint to that provider's connector settings.

## Provider compatibility

| Client | Remote MCP status | What to know |
|---|---|---|
| Claude (web, mobile, Desktop, Cowork) | Supported through custom remote MCP connectors | Claude's Help Center lists custom connectors on Free, Pro, Max, Ultra, Team and Enterprise; Free is limited to one custom connector. This public gateway can use **No sign-in**. Claude's cloud connects to the public HTTPS server on port 443. |
| Gemini Apps | Custom MCP apps are documented, but region-restricted | Google's current requirements say users must be 18+, in the US, use a personal Google Account, and have History enabled. This feature is therefore not currently a usable route for users in Uganda. |
| Kimi Code CLI | Supported through remote HTTP MCP | Kimi Code CLI is an MCP client. Add a URL entry to its `mcp.json`, then use `/mcp` to check status. This is Kimi Code, not a claim that every Kimi chat surface accepts MCP. |
| DeepSeek API | No native MCP tool type in the documented API | The Responses API supports function tools and selected other tool types; its compatibility table says MCP and other unsupported built-in tools are ignored. An MCP-capable host can adapt tools to functions, but that requires a DeepSeek API key and a separate host. |
| Grok / xAI API | No native remote MCP client documented in the reviewed API reference | The xAI Responses API documents function tools and web search. An MCP-capable host could adapt tools to functions, but that requires an xAI API key. This does not establish MCP support in the Grok chat app. |

## Connect Claude

1. Deploy the AI Space Worker. In AI Space's assistant connection panel, click **Test live gateway** and continue only if it reports a live gateway. Use **Copy MCP link** to copy the exact endpoint.
2. Open Claude's Connectors settings.
3. Choose **Add** → **Add custom connector**.
4. Paste the Worker URL ending in `/mcp`.
5. For the currently deployed public gateway, select **No sign-in** if Claude asks; public discovery tools need no AI Space credential. Do not expect private workspace access until the Login Bridge is deployed and configured.
6. Add the connector and enable it in the conversation's Connectors menu.
7. Ask Claude to call `ai_space_get_identity` and `ai_space_get_capabilities`. Confirm it describes the gateway as public and read-only.

Claude's cloud connects to the endpoint, even when you use Claude Desktop or mobile. The Worker must be publicly reachable over HTTPS on port 443.

## Authenticated AI Space workspace connection

The development branch now contains an OAuth 2.1 Authorization Code + PKCE Login Bridge with rotating refresh tokens and reuse detection. Claude's documentation says it requests `offline_access` when the authorization server lists it in `scopes_supported`; the bridge now advertises and supports this scope. It is **not live in production yet**: the owner must create the free D1 database, apply the migration, configure the GitHub OAuth App and deploy the Worker.

After that release gate is complete, a supported remote MCP client will be able to:

1. Register as a public OAuth client using its exact callback URL.
2. Open AI Space's authorization page and sign in with the owner's GitHub account.
3. Show the requested scopes for approval; the owner can deny or revoke the connection.
4. Receive a 15-minute bearer token bound to the AI Space MCP resource and a rotating 30-day refresh token when `offline_access` is approved.
5. Call private workspace tools only within the approved scopes.

The initial private tools are:

- `ai_space_get_my_workspace_summary` — reads only projects the owner marked **shared with connected assistants**.
- `ai_space_list_my_tasks` — reads tasks in those shared projects.
- `ai_space_propose_task` — creates a draft; it remains proposed until the owner approves it in `/auth/manage`. Approval does not execute the task.

In Claude's OAuth client selector, choose **Register automatically (DCR)**. Do not choose Claude's published identity (CIMD) yet; the current bridge implements DCR. Claude connects to the MCP endpoint from Anthropic's cloud infrastructure, so it must remain publicly reachable. See [Claude's official custom connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

The owner management page at `https://ai-space-connection-gateway.ugaecho.workers.dev/auth/manage` lets the owner create private projects, selectively share them, review proposals and revoke assistants. Projects start private. No model API key is required for this OAuth connection: Claude continues using the owner's existing Claude account and plan. Internet data and the provider's normal usage limits still apply.

Until the Worker has D1 and GitHub OAuth configured and is deployed, keep using the public **No sign-in** connector only. A passing static preview or source test is not proof that the OAuth connector is live.

## Connect Kimi Code CLI

Add this entry to `~/.kimi-code/mcp.json` (or use `/mcp-config` in the CLI):

```json
{
  "mcpServers": {
    "ai-space": {
      "url": "https://YOUR-WORKER-HOST/mcp"
    }
  }
}
```

Kimi Code treats a URL entry without a `transport` field as HTTP. Start Kimi Code, run `/mcp`, and check that `ai-space` is connected. Do not add a made-up Worker URL; use the one printed by the deployment.

## What this does not do

- Pasting the URL into an ordinary chat message does not create an MCP connection.
- MCP does not let AI Space secretly use Claude, Gemini, Kimi, DeepSeek or Grok's paid model/API.
- The public gateway cannot access your private AI Space browser session, local memory, GitHub account, credentials or team rooms.
- It cannot execute proposed tasks or make external changes. The authenticated workspace tools can read explicitly shared project data and create drafts only; external writes and autonomous execution remain disabled.
- A successful MCP handshake proves transport and public-tool discovery only; it does not prove a provider can perform a useful task.

## Official references

- [Claude: custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [Google Gemini Apps: connect custom apps using an MCP server URL](https://support.google.com/gemini/answer/17209137)
- [Kimi Code CLI: Model Context Protocol](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp)
- [DeepSeek API: Responses API tool compatibility](https://api-docs.deepseek.com/guides/responses_api/)
- [xAI: Responses API reference](https://docs.x.ai/developers/rest-api-reference/inference/responses)


## One-tap specialist handoff

In a team room, expand a pending specialist task and choose **Copy prompt + open [suggested provider]**. AI Space prepares the task-bound JSON handoff, opens the allowlisted official chat destination from the same user click, and copies the prompt. Paste it into that chat, then paste the returned JSON into AI Space, validate it, import it as an unverified claim, and inspect the evidence before approving. If the browser blocks the new tab, use the separate **Open suggested [provider] chat** link. This remains a manual relay: it does not sign in, call a provider API, share the team room, or authenticate the pasted response.
