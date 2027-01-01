# AI Space Project Factory

The Project Factory turns one idea into a structured, evidence-first five-stage project proposal.

## Workflow

1. **Discover** — research the problem, target users, existing alternatives and assumptions.
2. **Design** — define MVP scope, user flows, architecture, privacy boundaries and acceptance criteria.
3. **Build** — implement the smallest complete MVP on a feature branch.
4. **Verify** — test functionality, security and accessibility; retain reproducible results.
5. **Review and release** — independently review evidence, list limitations and prepare a release recommendation.

Each stage is assigned to a specialist role: researcher, architect, builder, tester and reviewer. The default routing suggestions are Gemini for research, Kimi for architecture, Claude for implementation, DeepSeek for testing and Grok for independent review. These are operator-facing suggestions, not active connections or claims that those providers have contributed. Every suggested provider is marked `not-verified` and every agent identity remains `unverified`. Dependencies are sequential so a downstream handoff cannot be prepared before the required upstream task is completed.

## Current capability boundary

The initial Project Factory implementation is a deterministic planning engine. It creates a proposal and a compatible AI Space team plan. It does **not** contact Claude, Gemini, DeepSeek, Kimi, Grok or any other provider; it does not create a GitHub repository, write files, run code or deploy a project. Provider presets must not be presented as connected agents. A local team room carries each suggested provider into its specialist task description so the visitor can prepare a manual handoff to that provider.

To execute a plan, a visitor must create a local team room, connect an actual provider or use the existing manual handoff flow, review returned work, and authorize repository or deployment actions individually. A returned specialist response is a claim until its evidence is checked.

## Data and safety

- Project idea, audience, constraints and success criteria are bounded before being stored in the proposal.
- No API keys or credentials are accepted by this module.
- Creating a blueprint has no external side effects.
- Publishing, spending, repository writes and deployment remain explicit approval-gated actions.
- Free/open-source tools should be assessed for licence, maintenance, security and device/runtime compatibility before adoption.

## API

- `createProjectBlueprint({ idea, targetUsers, constraints, successCriteria })`
- `validateProjectBlueprint(blueprint)`

The module returns protocol `ai-space-project-blueprint/v1` and embeds an `ai-space-team-plan/v1` proposal compatible with the existing mission orchestrator.
