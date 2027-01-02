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
