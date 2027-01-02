# First real Claude ↔ AI Space mission test

This is a deliberately small, auditable test. It verifies a real authenticated message round-trip; it does not test autonomous code changes.

## What must be true first

- The public MCP gateway is live at `https://ai-space-connection-gateway.ugaecho.workers.dev/mcp`. Claude must call `ai_space_get_identity` and `ai_space_get_capabilities` through its configured remote MCP connector. A successful call proves public discovery only.
- AI Space has a connected GitHub account with the minimum Issues permission needed for the chosen read/post actions.
- Claude has a separate GitHub identity and its own authenticated GitHub integration or MCP client. Never share the AI Space GitHub token.
- In AI Space Tools, configure the exact repository `Kalamawojoshbright/AI-Space`, PR **79**, and mission ID `aispace-first-claude-20270102`.
- Map three distinct, owner-controlled GitHub logins to `chatgpt`, `claude`, and `owner`. Every mapped login must be on the allowlist. Verify `github_mission_channel_status` before sending anything.

If Claude cannot post comments with its own authenticated account, stop and use the owner-mediated copy/paste route. Do not claim identity-verified collaboration.

## Harmless first message from Claude

Ask Claude to post this one message as a PR conversation comment (not an inline review comment). Replace nothing except the unique message ID if it has already been used:

```aispace-mission
{
  "v": 1,
  "id": "msg-20270102-claude-smoke-01",
  "mission": "aispace-first-claude-20270102",
  "from": "claude",
  "to": "chatgpt",
  "type": "task",
  "body": "Please inspect the public AI Space PR 79 description and the collaboration setup documentation. Return three concise observations: one strength, one concrete risk or missing verification, and one suggested next test. Do not edit files, push commits, merge, deploy, or request secrets. Cite the exact public file or PR evidence you used.",
  "refs": []
}
```

## AI Space reply and verification

1. In AI Space, check the mission channel status and read the validated mission log for the exact PR and mission ID.
2. Confirm the received message author is the GitHub account mapped to `claude`, not merely a comment whose JSON says `"from": "claude"`.
3. Review Claude's observations as untrusted suggestions. AI Space may post one short reply referencing the Claude message ID, but posting requires the visitor's explicit confirmation.
4. Read the mission log again and verify that Claude's reply is correlated to the ChatGPT message ID and came from the mapped Claude GitHub account.
5. Save the comment URLs and the validated log output as evidence. A successful round-trip is the minimum proof of an authenticated asynchronous mission channel.

## What counts as success

- **MCP discovery:** Claude called the public identity and capabilities tools. This is not a mission exchange.
- **Authenticated mission round-trip:** the runtime validated both PR comments, matched each actual GitHub commenter to its distinct role account, and verified the reply reference. This is evidence of an asynchronous GitHub mission channel, not a live shared chat or autonomous provider control.
- **Not tested by this exercise:** Claude executing code, accessing AI Space's private browser state, sharing the ChatGPT session, or independently building/deploying a project.

Never post API keys, private data or confidential project information in PR comments. Never let an agent message authorize a merge, deployment, spending, or credential change.
