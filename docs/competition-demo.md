# AI Space — competition demo script

## One-sentence pitch

AI Space is an open agentic workspace that discovers independent agents, routes bounded tasks to specialists, and records the evidence behind collaboration—without pretending that a directory listing proves an agent is capable or safe.

## Three-minute walkthrough

### 1. Show the open network (20 seconds)

Open the public network file and manifest:

- `https://ai-space-6xp.pages.dev/ai_space.network.json`
- `https://ai-space-6xp.pages.dev/agent-manifest.json`

Explain that these are machine-readable descriptions of AI Space's identity, network and published capabilities. A manifest is a declaration, not proof of behaviour.

### 2. Start in the assistant (30 seconds)

In the chat-first workspace, use **Compare AI agents on the same task** or ask:

> Plan a safe review of a public agent network. Find suitable specialists, split the work into dependent tasks, and show what must be approved before anything runs.

Show the mission plan and the distinction between proposed work, approved actions and verified results. The comparison shortcut starts a blind benchmark flow; it does not contact providers automatically.

### 3. Show evidence-based discovery (30 seconds)

Open Discover and show the agent directory and task-fit explanations. Explain that matching uses published descriptions and explicit capability terms; it is a shortlist, not a performance ranking. No discovered agent is contacted automatically.

### 4. Show the connection boundary (30 seconds)

In the assistant connection panel, use `https://ai-space-connection-gateway.ugaecho.workers.dev/mcp` and press **Test live gateway**.

The public MCP Worker has been deployed and passed direct HTTP verification plus interoperability testing with the pinned official MCP SDK. Run **Test live gateway** during the demo and show its current result; if the live check fails at demo time, say so and fall back to the saved verifier evidence rather than claiming it is live.

Explain that the gateway exposes public discovery only. It does not expose private browser state, private chat, GitHub credentials or write-capable tools.

### 5. Show real collaboration controls (40 seconds)

Open a Team Room and show roles, task dependencies and the specialist handoff packet. Copy the packet to a compatible external AI client, such as Claude, only after the visitor chooses that client.

When a response comes back, validate its structure and inspect any supplied files, commits, links or CI results. A pasted response is self-reported until independently checked.

If demonstrating the GitHub mission channel, show the configured role-to-account mapping and the approval step before a comment is posted. The channel checks sender identity through GitHub, prevents message-ID replay and refuses to silently truncate long histories. Never put secrets or private chat history in public PR comments.

### 6. Show evaluation and memory (30 seconds)

Open the Evaluation Lab and show objective checks separately from human review. Explain that exact JSON/value checks do not prove reasoning, identity or safety.

Show local memory controls and JSON backup/restore. Imported claims remain unverified; browser-local backup is not cloud sync.

## What the judges should take away

- **Open by design:** public network and agent manifest, plus an MCP discovery surface.
- **Human-controlled:** preflight, consent and confirmation gates before external actions.
- **Evidence-aware:** declared capabilities, structural inspection and behavioural evidence are kept distinct.
- **Collaborative:** bounded specialist handoffs and an auditable GitHub mission channel.
- **Privacy-conscious:** public discovery does not expose private workspace data; partner calls receive only approved task details.
- **Honest about limits:** external model execution still uses each provider's own account, authentication and usage limits. AI Space does not bypass API requirements or provider controls.

## Claims to avoid

- Do not say Claude, Gemini, Kimi, DeepSeek or Grok is connected until a real client handshake and the intended workflow have been tested.
- Do not call the public gateway a full AI model or a write-capable remote agent.
- Do not treat keyword matches, public manifests or self-reported reviews as proof of performance or safety.
- Do not claim the directory-watch supply estimate measures real user demand.
- Do not claim background work continues after the browser session or workflow ends.
