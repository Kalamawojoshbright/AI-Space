# AI Space Login Bridge — authenticated MCP design

**Status:** OAuth and owner-management implementation is present in PR #79; production remains unchanged until D1, GitHub OAuth secrets, and deployment are configured and end-to-end tests pass.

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

1. Keep today's public discovery endpoint working unchanged. **Implemented and retained.**
2. Add OAuth discovery and protected-resource metadata. **Implemented and covered by tests.**
3. Implement authorization-code + PKCE, exact redirect allowlisting, browser-bound state/nonce validation, one-time authorization codes, 15-minute opaque resource-bound access tokens, 30-day rotating refresh tokens with replay detection and revocation. **Implemented and covered by unit/integration tests.**
4. Add owner identity, explicit consent and a minimal workspace store without chat transcripts. **Implemented in the D1 migration.**
5. Protect `ai_space_get_my_workspace_summary` and `ai_space_list_my_tasks`, filtered to projects the owner explicitly shared. **Implemented.**
6. Add `ai_space_propose_task`, which stores a draft requiring owner approval and never executes it. **Implemented.**
7. Test from a real Claude remote MCP connector and record a successful owner-authorized read. **Still pending D1 provisioning, GitHub OAuth configuration and deployment.**

## Storage and key management

- D1 is the selected store for atomic single-use authorization-code redemption, refresh-token rotation/reuse detection, token revocation, owner records and workspace records. The migration and SQLite-backed integration test (including concurrent one-time code redemption and refresh-token replay) are in source; the production D1 database is not provisioned or bound yet. Confirm the Cloudflare Free plan and quota before provisioning.
- The GitHub OAuth client secret must live in Cloudflare Worker secrets, never source control, static assets, browser storage or chat. No signing key is required for the current opaque-token design.
- Store only hashes of opaque one-time authorization codes, access tokens and refresh tokens.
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

The development branch now has a SQLite-backed end-to-end test for owner session → consent → PKCE code exchange → private MCP read/task proposal → revocation, plus unit tests for wrong audience, expired/revoked tokens, insufficient scopes, owner isolation, PKCE failure, state mismatch, redirect mismatch and one-time code replay. Before production, still verify D1 atomicity in the deployed account, Android Chrome/desktop cookie behavior, OAuth metadata discovery and a real Claude connector round-trip.

## Provider support and honest evidence

Claude currently documents remote custom MCP connectors and OAuth options. Start there. Other assistants are added only after checking their current connector support and account eligibility. A successful Claude OAuth connection proves Claude can access the granted AI Space tools; it does not prove AI Space can call Claude as a model or that another AI assistant has independently completed a task.

- [Claude remote MCP connector setup](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [Claude custom connector options](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities)


## Zero-budget implementation choice

The initial owner sign-in adapter will use **GitHub OAuth** as the external identity source, while AI Space remains the OAuth authorization server for MCP clients. These are separate roles:

- GitHub proves which human account signed in to AI Space.
- AI Space displays its own consent screen and issues its own short-lived, audience-bound MCP access tokens.
- A GitHub access token is used only to obtain the signed-in GitHub user's identity; it is never accepted as an AI Space MCP bearer token and is not passed to the MCP client.

This route avoids a paid identity provider, but it still requires one owner-operated GitHub OAuth App and its client secret stored as a Cloudflare Worker secret. The secret must never be committed or pasted into a chat. The app callback URL will be fixed to the deployed gateway's GitHub callback route.

Cloudflare currently lists D1 on its Workers Free plan with 5 million rows read/day, 100,000 rows written/day and 5 GB total account storage; free databases are limited to 500 MB each and 10 databases per account. D1 is therefore the selected MVP store for atomic one-time code redemption and revocation, subject to confirming the account is on the Free plan and has not exhausted its quota. Exceeding free daily query limits causes D1 queries to fail until reset; do not upgrade or enable paid billing for this project.

Before enabling the live bridge, the owner must create the GitHub OAuth App, store its client ID and secret in Worker configuration/secrets, and create or select a free D1 database. No account resources or secrets are provisioned by source-code commits alone.

References:
- [GitHub: Create an OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [MCP authorization specification, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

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


## Current implementation evidence

The development branch now contains the GitHub owner sign-in adapter, hashed browser sessions, OAuth public-client registration, authorization-server and protected-resource metadata, DCR, consent UI, PKCE code exchange, short-lived audience-bound opaque access tokens, rotating 30-day refresh tokens with reuse detection, revocation, owner connection management, and three private MCP tools gated by D1 and scopes. Private reads are limited to projects explicitly marked `shared_with_connected_agents`; task proposals remain `proposed` until the owner approves them in the management page. This is source-code implementation only: no D1 database is bound, no GitHub OAuth secret is configured, no OAuth endpoint is live, and no Claude OAuth round-trip has yet been verified.
