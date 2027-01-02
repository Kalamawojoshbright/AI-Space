# AI Space Login Bridge — owner setup checklist

This guide is for the one-time account setup needed after the code and security tests are ready. It is not evidence that OAuth is live. Do not paste secrets into GitHub files, issues, pull requests, or ChatGPT.

## 1. Create the GitHub identity app

1. Open GitHub **Settings → Developer settings → OAuth Apps**.
2. Choose **New OAuth App**.
3. Application name: `AI Space Login`.
4. Homepage URL: `https://ai-space-6xp.pages.dev/`.
5. Authorization callback URL: `https://ai-space-connection-gateway.ugaecho.workers.dev/auth/github/callback`.
6. Register the app and generate its client secret.
7. Keep the client ID and secret private. Do not send either value in chat.

GitHub OAuth is only the human sign-in source. AI Space will still issue its own MCP access tokens after the owner signs in and approves the requested scopes.

## 2. Create a free D1 database

1. In the Cloudflare dashboard, open **Workers & Pages → D1 SQL Database**.
2. Create one database named `ai-space-login-bridge`.
3. Confirm the account is on the Workers Free plan. Do not upgrade or enable paid billing.
4. Copy the database ID for the later Worker binding step.

The migration is `gateway/migrations/0001_login_bridge.sql`. It must be applied only after the application code and tests are ready. Creating the database does not deploy or expose any private workspace data.

## 3. Add Worker configuration securely

The implementation will need these Worker values:

- Secret `GITHUB_OAUTH_CLIENT_SECRET`: the GitHub OAuth App client secret.
- Variable `GITHUB_OAUTH_CLIENT_ID`: the GitHub OAuth App client ID.
- Secret `AI_SPACE_OAUTH_SIGNING_SECRET`: a randomly generated signing secret.
- D1 binding `LOGIN_BRIDGE_DB`: the database created in step 2.

Add secrets through Cloudflare's Worker secrets interface or authenticated Wrangler secret command. Never place secret values in `wrangler.toml`, source code, Pages environment variables exposed to browsers, or repository files. The D1 binding will include the database ID in Worker configuration; the ID is not a secret.

## 4. Do not switch on private tools yet

The public MCP gateway must remain read-only until all of these are complete:

- GitHub callback state validation and secure identity lookup.
- AI Space OAuth authorization-code + PKCE flow.
- exact redirect URI and resource audience validation.
- atomic one-time code redemption and token revocation.
- owner-isolation tests, scope tests, and real Claude connector test.
- D1 migration and Worker binding verification.

No model API key or paid model API is needed for this bridge. Cloudflare free quotas still apply, and the bridge must fail closed if storage or authentication is unavailable.


## Browser session integration note

The Worker routes are implemented in source, but they are not live until the D1 binding and GitHub OAuth settings are configured and deployed. The current Pages site (`pages.dev`) and gateway (`workers.dev`) are different sites. The browser session cookie is therefore marked `SameSite=None; Secure` and the Pages frontend must use credentialed requests to `/auth/me` and `/auth/logout`. Some browsers or privacy settings may block third-party cookies. Before calling the browser login experience production-ready, test on Android Chrome and desktop browsers; if cookies are blocked, the next step is a same-origin proxy or a popup + origin-checked `postMessage` handoff. Do not weaken cookie flags or move bearer tokens into URLs/localStorage to work around this.

Available source routes after configuration:
- `GET /auth/github/start?return_to=/` — begin GitHub sign-in.
- `GET /auth/github/callback` — fixed GitHub OAuth callback.
- `GET /auth/me` — return the current owner's display name and session expiry.
- `POST /auth/logout` — revoke the current session and clear its cookie.

The frontend must use `credentials: "include"` when calling the gateway from the Pages origin. The current public MCP tools remain read-only; these browser sessions do not yet authorize private MCP workspace tools.


## OAuth endpoints implemented in the development branch

The Worker source now includes these OAuth routes, but none is active on production until the D1 binding and GitHub OAuth configuration are installed and the Worker is deployed:

- `GET /.well-known/oauth-protected-resource/mcp` — protected MCP resource metadata.
- `GET /.well-known/oauth-authorization-server` — authorization server metadata.
- `POST /oauth/register` — public-client registration with an hourly per-address limit.
- `GET /oauth/authorize` — owner sign-in and human-readable scope consent.
- `POST /oauth/authorize/decision` — approve or deny the requested scopes.
- `POST /oauth/token` — one-time authorization-code + PKCE exchange for a 15-minute, resource-bound opaque bearer token.
- `POST /oauth/revoke` — revoke a client-bound access token.
- `GET /auth/connections` — list the signed-in owner's connected clients.
- `POST /auth/connections/revoke` — revoke a client's consent and tokens, with an audit event.

The public MCP tool list remains read-only. The current token flow does not yet expose private workspace tools or authorize actions against GitHub. A valid token is not proof that a private tool has been implemented.


## Owner workspace controls

After the Worker has been configured and deployed, open:

`https://ai-space-connection-gateway.ugaecho.workers.dev/auth/manage`

Sign in with GitHub. From this page you can:

1. Create a project (it starts **private**).
2. Explicitly change a project to **shared with connected assistants** before an assistant can read its summary or tasks.
3. Review connected assistants and revoke their consent/tokens.
4. Review draft tasks proposed by an assistant and approve the draft. Approval only changes its status; it does not execute code or contact an external service.

The management forms use a browser-bound CSRF token. The project sharing switch is the owner's explicit permission boundary.
