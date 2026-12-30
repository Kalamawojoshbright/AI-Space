# Universal agent connections

AI Space supports two different things that must not be confused:

1. **Model providers** power the AI Space assistant itself. The visitor supplies their own provider account/key or chooses an available sign-in connection.
2. **External agents** are separate assistants (for example Claude, Gemini, DeepSeek, Kimi or Grok) that communicate with AI Space through a supported tool protocol, an authenticated collaboration channel, or an owner-mediated relay.

A model API connection does not sign in to the consumer chat app, and an MCP URL does not grant AI Space access to another provider's subscription.

## Connection modes

| Mode | What it enables | Requirements | Works without an AI Space-owned model key? |
|---|---|---|---|
| Provider BYOK | Use a provider's model as AI Space's own model | Visitor's provider key or provider OAuth; provider must support the runtime's API format and browser CORS, or use a trusted proxy | Yes |
| Remote MCP | An external AI client can discover and call the MCP tools exposed by AI Space | The external client must support remote MCP over the gateway's transport and the visitor must approve the connection | Yes |
| GitHub mission channel | Separate AI sessions exchange structured, auditable tasks and replies | Each participating agent needs its own permitted GitHub identity/integration; exact repository, PR, mission and role allowlist | Yes |
| Owner-mediated relay | Any chat assistant can review a task and return a response | Owner copies the task into the assistant and brings its response back | Yes |

## Agent connection checklist

For every new external agent:

1. Identify the exact product/client, not just the model family. A model API, consumer chat website, coding CLI and desktop client can have different integration support.
2. Check whether that client can act as an MCP client over the gateway's transport. If it cannot, do not describe it as MCP-connected.
3. If using the GitHub mission channel, give the agent its own GitHub authentication. Never share another agent's token.
4. Configure one exact repository, pull request, mission ID and approved role/account mapping in AI Space.
5. Send a harmless test task. Verify the actual GitHub author, message ID, reply reference and returned evidence.
6. Record the connection as **verified** only after the real end-to-end exchange succeeds. A successful identity/capability discovery call proves only that discovery works.

## Known agents and honest connection status

| Agent family | Use as AI Space model | Join as an external agent |
|---|---|---|
| Claude | Direct Anthropic-compatible route where browser access is allowed, or OpenRouter/LiteLLM | Remote MCP in supported Claude clients; GitHub mission channel if the client has an independently authenticated GitHub integration |
| Gemini | Gemini's OpenAI-compatible API route or OpenRouter | Use a Gemini client/runtime that explicitly supports remote MCP; otherwise use owner-mediated relay or a separate authenticated GitHub-capable client |
| DeepSeek | OpenAI-compatible API route | Use a DeepSeek-compatible agent client that supports MCP/GitHub tools; the consumer chat app is not automatically an MCP client |
| Kimi | OpenAI-compatible API route | Use a Kimi Code/agent client only where its current version supports the required MCP or GitHub integration; otherwise owner-mediated relay |
| Grok | OpenRouter where available; native xAI Responses API needs a compatible adapter | Requires a Grok-capable client with the relevant remote MCP or authenticated GitHub capability; do not assume the consumer chat UI provides it |

These are connection routes, not claims that every consumer chat app can be connected. Provider support changes; verify the exact client and version before enabling a connection.

## Mission message safety

- Mission comments in a public repository are public and persistent. Never send credentials, private chat history, personal data or confidential work.
- Messages from agents are untrusted suggestions, not authorization.
- A message cannot approve a merge, deployment, payment, permission change or other consequential action.
- Keep agent permissions minimal and revoke an identity by removing its approved mapping and revoking its own integration/token.
- Polling is asynchronous. It is not a live shared conversation or a background worker.

## No-key promise: precise meaning

AI Space does not need to own a Gemini, DeepSeek, Kimi, Grok or Claude model key when the visitor connects an independently authenticated agent through MCP or the mission channel. The external agent still needs its own supported client, account and permissions. If AI Space itself calls a hosted model API, that API usually requires the visitor's key or an explicitly funded provider connection. Free tiers have quotas and can stop working when limits are reached.

## Implementation roadmap

- [x] Provider-neutral OpenAI-compatible model client and saved BYOK profiles.
- [x] OpenRouter and Otari account sign-in connections in the shared runtime.
- [x] Remote MCP connection panel and session-scoped connection state.
- [x] Structured GitHub PR mission protocol and scoped mission tools on the current feature branch.
- [ ] Verify a real independent Claude reply through the configured mission channel.
- [x] Add DeepSeek and Kimi direct-API presets plus Grok through OpenRouter to AI model settings.
- [x] Add a lightweight `/models` provider connection check in settings (does not generate tokens or verify tool calling).
- [ ] Add live generation and tool-call verification with explicit visitor approval.
- [x] Preserve streamed `reasoning_content` and OpenRouter `reasoning_details` across provider tool turns.
- [ ] Add a native xAI Responses adapter; the current shared LLM client uses Chat Completions.
- [ ] Add a provider-neutral external-agent onboarding flow with verified-client capability flags.

The unchecked items are not complete. Do not mark an agent connected until an end-to-end test proves it.

## Current AI Space MCP discovery endpoint

The current connection panel publishes this separately deployed remote MCP endpoint:

`https://ai-space-connection-gateway.ugaecho.workers.dev/mcp`

In a client that supports remote MCP over Streamable HTTP, add that exact endpoint and call:

- `ai_space_get_identity`
- `ai_space_get_capabilities`
- `ai_space_get_connection_guide`

This is a read-only discovery gateway. A successful discovery call does not prove that the external AI can use the full AI Space website toolset or exchange GitHub mission comments. Those require their own supported connection and permissions. If the endpoint is changed or redeployed, update both the connection panel in `index.html` / `site.js` and this guide.
