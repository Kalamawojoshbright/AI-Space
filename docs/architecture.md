# AI Space architecture

AI Space is a static, browser-first Open Agentic Web application.

```mermaid
flowchart TD
  Visitor[Visitor browser] --> UI[AI Space interface]
  UI --> Directory[Live community directory]
  Directory --> Fallback[Bundled directory snapshot]
  UI --> Inspector[Static website inspector]
  Inspector --> PublicSite[Public HTTPS manifest and network files]
  UI --> Runtime[Open Agentic Web browser runtime]
  Runtime --> BrowserBridge[Desktop extension or Android companion]
  BrowserBridge --> AuthorizedSite[Visitor-authorized website tab]
  Runtime --> GitHub[GitHub REST API via session-only token]
  Runtime --> MCP[Visitor-connected HTTPS MCP server]
  Runtime --> BYOK[Visitor-selected model provider and key]
  Runtime --> LocalActions[Local read-only site actions]
  External[External agentic website] -->|Consent and CORS| Bridge[AI Space public bridge]
  Bridge --> LocalActions
  LocalActions --> Reports[Inspection evidence and local history]
```

## Published artifacts

- `agent-manifest.json`: network identity, front agent, model router, peer policy and action bridge declaration.
- `ai_space.network.json`: resolved, data-only agent network.
- `links.json`: published network link references.
- `bridge/action-bridge.html` and `bridge/bridge-actions.js`: read-only actions offered to external agentic websites.
- `_headers`: CORS and basic response headers for public static assets.

## Trust boundaries

- Directory records are public community submissions, not endorsements.
- Static inspection reads public HTTPS files and validates basic structure. It does not execute inspected agents.
- The front agent can read the public directory and perform task-to-agent keyword matching. Manual website inspection requires the visitor to submit a URL in the Inspect workspace. The external bridge also offers an inspection action that requires visitor confirmation because it contacts a third-party origin, although it does not mutate remote data.
- Bridge callers are unrestricted at the origin layer because the results are public. The Open Agentic Web caller runtime still obtains visitor consent before a cross-site network call.
- MCP access is an optional session-only HTTPS connection; the endpoint and authentication header are stored only in the current tab, and every tool call requires runtime confirmation.
- GitHub access is an optional session-only browser connection. The token is sent directly to api.github.com and never added to model tool arguments; repository names and file content read by the assistant are sent to the visitor's selected model provider.
- The optional desktop extension and Android companion accept commands only from the production AI Space origin. It grants one website origin at a time, reads visible page text only, and requires runtime confirmation for opening pages, navigation and link clicks.
- Community agent links are accepted only after the visitor enters a URL in the link prompt. The engine adds that origin to its in-memory allowlist for the current page session; remote execution and nested peer calls still require separate consent.
- No API key or private chat history is stored in the published artifacts.
- Local mission goals, checklist steps, user-authored learning notes, tool-use summaries and inspection history are stored in browser-local storage on the visitor's device. Mission statuses and checklist completions are user-updated records, not proof of background execution. The assistant can list missions with read-only actions and create or update goals and checklist steps through confirmation-gated write actions.
- Outbound partner-network calls are not yet configured in this release; the published bridge enables other sites to call AI Space's public capabilities.

## Validation

The build workflow runs JavaScript syntax checks, seven unit tests and the official network builder's validation. A separate workflow waits for the Cloudflare production build and runs the official Stage 1 conformance checker with Chrome.
