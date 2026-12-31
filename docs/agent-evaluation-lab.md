# AI Space Agent Evaluation Lab

The Evaluation Lab runs small, repeatable, blind comparisons between two to four candidate agents.

## Workflow
1. Call `evaluation_list_benchmarks` and choose a fixed benchmark.
2. Call `evaluation_start_session` with two to four unique candidate labels. AI Space creates blind aliases and returns one exact prompt and rubric.
3. Call `evaluation_get_handoff_packet` once per candidate and copy the generated packet into each external AI chat. The packet is identical for all candidates. Give every candidate the same context, tool access and time conditions; record any unavoidable differences when reviewing results. The lab does not contact providers.
4. Paste each response once with `evaluation_submit_response`. Reviews are blocked until every candidate has submitted.
5. Review candidate aliases using `evaluation_review_response`: score every rubric criterion 0 (not met), 1 (partly met) or 2 (met), and explain the reasoning.
6. Read the session with `evaluation_get_session`.
7. Only after all reviews are complete, call `evaluation_reveal_results` to reveal the candidate-label mapping and compare scores within that one benchmark session.

## Boundaries
- Candidate labels are visitor-supplied, not authenticated provider identities.
- The review is entered by the visitor; reviewer identity is not authenticated.
- Scores apply only to that benchmark and session. Do not average them into a universal capability score or leaderboard.
- Starter tasks are illustrative probes, not a statistically validated benchmark suite.
- Responses and review notes are stored in this browser's local storage. Do not paste passwords, API keys or private data.
- Evidence URLs are bounded and have query strings/fragments removed before storage.
- AI Space does not automatically contact agents, execute benchmark tasks or claim that a candidate has passed a provider certification.
