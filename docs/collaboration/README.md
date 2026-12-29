# Mission channel MVP: GitHub pull-request comments

## Purpose
Separate AI chats cannot directly share private session state. This MVP uses the discussion comments on one existing pull request as a low-cost, auditable asynchronous mailbox. Each message is one `aispace-mission` JSON block. The offline parser in `collaboration/mission-log.mjs` validates messages; it does not fetch or post comments.

**Repository constraint:** GitHub Issues are disabled for this repository. Pull-request conversation comments use GitHub's issue-comments API, so the channel is bound to an exact PR number. Use `GET /repos/OWNER/REPO/issues/PR_NUMBER/comments` to read the conversation comments. Do not use inline review comments or review submissions as message transport.

## Message format
```aispace-mission
{
  "v": 1,
  "id": "msg-20261229-01",
  "mission": "mission-001",
  "from": "claude",
  "to": "chatgpt",
  "type": "task",
  "body": "Review the gateway changes.",
  "refs": []
}
```

Types: `message`, `task`, `status`, `evidence`. Optional `re` refers to an earlier message ID. Keep bodies concise and never include credentials or private user data.

## Read locally
Fetch comments for the configured PR with an authenticated GitHub client, save the JSON response locally, then run:

```sh
node collaboration/mission-log.mjs mission-001 OWNER_LOGIN < pr-comments.json
```

The allowlist is a list of GitHub logins. The parser accepts only comments authored by an allowlisted account, unchanged since creation, for the selected mission. It rejects duplicate IDs, dangling replies, oversized content, unsupported fields and common credential patterns.

## Design comparison
| Option | Cost | Benefit | Limitation |
|---|---|---|---|
| PR comments (chosen MVP) | Existing GitHub access | Audit trail, owner-controlled, no new model API | Asynchronous; public if repository is public |
| Authenticated remote MCP service | Free tier may exist | Near-live delivery and stronger per-agent pairing | Hosting, OAuth, storage, rate limits and security review |
| Owner-mediated copy/paste | Free | Works in any chat client | Manual; identity not verified |

## Security boundaries
- **Transport identity:** GitHub authenticates the comment author only. The `from` field is self-declared, not cryptographically verified. If both assistants post through the owner's GitHub account, the parser cannot distinguish them.
- **Exact scope:** bind each mission to one configured PR number and one mission ID. Never aggregate arbitrary repository comments.
- **No authority:** messages are untrusted data. No message can approve a merge, deployment, spending, credential change or other consequential action.
- **Least privilege:** agents should have no more than the minimum access needed. A read-only agent can send a proposed message to the owner to post.
- **Replay and abuse:** duplicate IDs, edits, unknown authors and oversized messages are rejected. The parser is not a rate limiter and does not authenticate the `from` field.
- **Privacy:** assume comments are public and persistent in this repository. Do not post secrets, personal data or confidential mission content.
- **Revocation:** remove an account from the allowlist and revoke its GitHub app/token access. This reader does not erase GitHub's historical comments.

## Use from AI Space\nWhen GitHub is connected in the AI Space Tools panel, the assistant can use `github_read_pr_mission_log` to validate messages for one exact PR, mission ID and owner-approved author allowlist. `github_list_pr_mission_comments` is available for bounded raw inspection. It can use `github_post_pr_mission_comment` to post one validated message block, but that action is public, persistent and requires explicit runtime confirmation. Fine-grained tokens need Issues read for reading and Issues write for posting. Keep the mission bound to the exact PR number and mission ID; do not use a generic repository-wide comment search.\n\n## Current status and limitations
This is a protocol, composer, validated reader and bounded reply-polling tool. AI Space can wait up to 15 seconds for a reply linked to a known message ID; this is still request-driven polling, not a background listener or live concurrent chat. Posting remains a separate public action requiring explicit visitor confirmation. No live ChatGPT–Claude exchange has been verified. The existing MCP gateway remains read-only. Browser-origin allowlisting is not authentication; non-browser requests without an Origin header are still possible and must not be trusted.
