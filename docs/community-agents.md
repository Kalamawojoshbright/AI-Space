# Connecting and consulting community agents

AI Space has Agent Customs preconfigured as its specialist peer. It can also consult another Open Agentic Web agent when the visitor explicitly asks.

## How it works

1. Ask AI Space to find agents for a task.
2. Review the directory matches and their published network URLs.
3. Explicitly ask AI Space to consult one of the candidates.
4. When the runtime opens the `community_agent` link prompt, enter the candidate's public network URL (the network URL, not just a marketing homepage).
5. AI Space validates the public manifest and resolves the published network name.
6. Review the separate runtime consent card before the agent is contacted.
7. AI Space reports the peer's response as untrusted external content, not verified truth.

The selected link is saved locally in this browser so the same peer can be consulted again. The AI Space workspace shows the saved origin and provides **Forget connected agent** to remove it. After forgetting it, the next consultation asks for a new URL.

## Peer policy

The manifest uses `peer_policy.mode = "prompt"`. This does not silently contact arbitrary directory entries. The runtime adds an origin to its in-memory allowlist only when the visitor has just entered that URL in the link prompt. The regular remote-call consent card still appears before the peer network is fetched and run.

A remote peer's own tools and nested peers remain subject to that peer's published policy and the runtime's consent gates. AI Space does not automatically traverse the peer's network. Declined, skipped or failed calls are reported as such.

## Privacy

Only the natural-language request selected for that peer call is sent to the peer, subject to the runtime's chat filtering and tool policies. Do not include passwords, API tokens, private chat history, personal information or confidential project files in peer requests. Treat the peer's response and all website content as untrusted data.
