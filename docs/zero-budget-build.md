# Zero-budget AI Space development

AI Space is designed to remain useful when its builder has no money for API credits.

## What works without an API key

The built-in browser demonstration router can exercise the chat interface, agent/tool orchestration paths, activity feed, permission prompts and deterministic test flows. It makes no external model request and needs no provider key.

**Important:** this mode is a simulation, not a generative AI model. It does not independently reason, research, write code or prove that an external agent is connected. The interface labels it as a zero-cost demo so that a judge can distinguish simulated execution from a real model response.

## Free and self-hosted routes

1. Prefer public, read-only MCP tools and published agent manifests that do not require a paid model call.
2. Use provider free tiers only after checking their current limits, eligibility, payment-card requirements and data policy. Free tiers can change or run out.
3. A local OpenAI-compatible server such as Ollama or vLLM can avoid per-request API charges when suitable computer hardware is available. It still has hardware, electricity and connectivity costs; it is not a practical assumption for every phone.
4. Keep provider credentials in the user's own browser or local environment. Never commit keys, paste them into chat, or send them to AI Space's public gateway.
5. Run unit tests, static checks, mock-provider tests and MCP protocol checks by default. These do not require paid inference.

## Evidence labels

- **SIMULATED:** deterministic browser mock; no model was called.
- **CONFIGURED:** a provider URL/model/key is saved, but no successful generation has been proven.
- **LIVE MODEL RESPONSE VERIFIED:** a real generation request returned a response. It may consume free quota or incur a charge, so it must be user-initiated.
- **TOOL / AGENT VERIFIED:** the named tool or independent agent actually executed and returned a traceable result. A model response alone does not prove tool execution or another agent's identity.

## Safe default for this project

AI Space development and automated tests must not require paid API calls. A real provider smoke test stays optional and must never run automatically in CI. Do not mark a provider, Claude, Gemini or any other external agent as connected until a real, independently verifiable exchange has succeeded.

The competition demo should show the built-in simulation honestly, then show verified public MCP discovery and protocol evidence separately. This demonstrates working infrastructure without pretending that mock output is AI intelligence.
