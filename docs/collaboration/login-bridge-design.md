# AI Space Login Bridge — authenticated MCP design

**Status:** design approved for implementation; public gateway remains unchanged and read-only until each security gate is complete.

## Product promise

Let an AI assistant that the visitor already uses connect to the visitor's AI Space workspace through the assistant's supported remote MCP connector. The visitor signs in to **AI Space** once through an OAuth consent screen and grants that assistant a narrow permission set. The assistant continues to run on its own provider account, plan, model access and usage limits.

This is not a way for AI Space to borrow Claude/ChatGPT/Gemini browser cookies, subscription sessions, private chat history or hidden provider APIs. It does not bypass API billing or plan restrictions.

## Two distinct identities

1. **Human / workspace owner:** authenticates to AI Space and approves scopes for a client.
2. **AI client:** Claude (or another MCP client) identifies itself using its supported OAuth client identity / dynamic registration. This proves which MCP client is requesting access, not which model generated a particular sentence.

AI Space must never ask a user for a provider password, browser cookie, session token or API key to make this connection.

## Proposed topology

```
Claude remote MCP client
  | OAuth 2.1 Authorization Code + PKCE
  v
AI Space authorization server (same Cloudflare Worker initially)
  | short-lived, audience-bound access token
  v
AI Space MCP resource server
  | scope + owner + client + expiry checks
  v
Workspace service / storage
  | per-owner project/task records
  v
Permission-checked tools + audit events
```

The authorization server may later be split from the MCP Worker. Do not add a database or durable storage dependency until its free-tier limits and operational costs are checked.

## Protocol requirements

Implement the MCP authorization profile matching the deployed protocol version and current MCP authorization specification. At minimum:

- OAuth 2.1 authorization-code flow with PKCE (S256); no implicit or password grant.
- Protected Resource Metadata (RFC 9728) at the MCP resource's well-known endpoint.
- Authorization Server Metadata (RFC 8414) or supported OpenID Connect discovery.
- Exact redirect URI matching; validate issuer, audience, state, PKCE verifier, expiry and scopes.
- Bearer access tokens only in the Authorization header; never in URLs.
- Tokens audience-bound to the AI Space MCP resource; reject tokens issued for other services.
- Short-lived access tokens. Refresh-token rotation/reuse detection only if refresh tokens are actually needed.
- Dynamic client registration / client identity metadata only after strict validation and rate limiting.
- Never accept a provider access token as an AI Space access token.

Reference: [MCP Authorization Specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization).

## Initial scope model

| Scope | Permitted operations | Default |
|---|---|---|
| workspace:read | Read the owner's explicitly shared project summaries and task status | Ask at connection |
| tasks:propose | Create a draft task or append a proposed result, not execute it | Off; explicit consent |
| tools:read | Discover available tools and inspect their schemas | Ask at connection |
| tools:execute | Invoke a specifically allowlisted read-only tool | Off; per-tool approval |
| actions:write | Mutate a project, repository, publish, send or otherwise change an external system | Not in MVP; always fresh owner approval |

No wildcard admin, all, or implicit write scope. The owner can revoke a client and its tokens independently.

## First implementation slice (MVP)

1. Keep today's public discovery endpoint working unchanged.
2. Add the OAuth discovery and protected-resource metadata endpoints; add conformance tests before enabling protected tools.
3. Implement authorization-code + PKCE, exact redirect allowlisting, state/nonce validation, one-time authorization codes, short-lived signed tokens and token revocation.
4. Add a minimal workspace identity and consent record. Do not store chat transcripts by default.
5. Protect one harmless tool: ai_space_get_my_workspace_summary, returning only the owner's explicitly selected demo/project summary.
6. Add ai_space_list_my_tasks as read-only, scoped to the authenticated owner.
7. Test from a real Claude remote MCP connector, record the connector/client metadata and a successful owner-authorized read. No write tools in the first release.

## Storage and key management

- Use a Cloudflare-supported persistent store only after provisioning and verifying its current free allowance. KV is suitable for short-lived lookup/state records but not assumed to provide transactional single-use code redemption; choose D1 or Durable Objects for atomic authorization-code consumption and token revocation if required.
- Signing keys must live in Cloudflare Worker secrets, never source control, static assets, browser storage or chat. Rotate keys with a documented overlap window.
- Store only hashes of opaque one-time codes and refresh tokens where applicable.
- Store consent grants as owner ID, client ID, exact scopes, creation/expiry/revocation timestamps and a human-readable purpose.
- Do not store provider credentials or attempt to reuse provider browser sessions.
- Add rate limits, abuse monitoring, bounded request bodies and no-store headers to auth endpoints.

## Threat model and release gates

- **Confused deputy:** bind every token to one owner, one client, one resource audience and explicit scopes.
- **Cross-owner access:** every workspace lookup must be owner-filtered server-side; client-supplied owner IDs are never authority.
- **Replay:** one-time code consumption must be atomic; PKCE and state are mandatory.
- **Redirect attacks:** exact registered redirect URI match; no wildcard hosts or open redirects.
- **Token leakage:** no URL tokens, logs, analytics, error-body reflection or browser localStorage for server-issued bearer tokens.
- **Prompt injection:** all workspace content and agent messages are untrusted data, never permission.
- **Write abuse:** no write scope in MVP; any later write operation needs tool allowlisting, explicit approval and audit record.
- **Denial of service:** rate-limit discovery, registration, authorize, token and MCP calls.

Do not deploy or enable OAuth-protected workspace tools until tests cover invalid signatures, wrong audience, expired/revoked tokens, insufficient scopes, owner isolation, PKCE failure, state mismatch, redirect mismatch, code replay and concurrent redemption.

## Provider support and honest evidence

Claude currently documents remote custom MCP connectors and OAuth options. Start there. Other assistants are added only after checking their current connector support and account eligibility. A successful Claude OAuth connection proves Claude can access the granted AI Space tools; it does not prove AI Space can call Claude as a model or that another AI assistant has independently completed a task.

- [Claude remote MCP connector setup](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [Claude custom connector options](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities)

## Acceptance criteria

- Existing public discovery tools still work without sign-in.
- Claude can discover the authorization server, authenticate the human owner, obtain a scoped token and call one owner-authorized read-only workspace tool.
- A second owner cannot read the first owner's data.
- Revocation blocks subsequent requests.
- All security tests above pass.
- No paid model API is required for implementation or automated testing. Cloud hosting/storage quotas and user internet data still apply.


## Database schema milestone

The first D1 schema is now checked in at `gateway/migrations/0001_login_bridge.sql`. It defines separate owner identities, registered OAuth clients, owner-approved consent grants, hashed one-time authorization codes, hashed opaque access tokens, minimal project/task records and audit events. It deliberately stores no provider API keys, browser cookies or private chat transcripts.

**Not deployed:** the SQL file is a source migration only. No D1 database has been created, no binding has been added to the Worker, and no OAuth endpoint is live. This is intentional until the identity provider, D1 resource and secret/key configuration are selected and tested. The migration must be validated against a disposable SQLite/D1 database before application.

The first protected MCP tools must always derive the owner from the validated bearer token. They must never accept an owner ID supplied by the model as authorization. Code redemption must be a single atomic conditional update so a code cannot be redeemed twice; access-token lookup must check resource, expiry, revocation, client, owner and scopes on every request.
