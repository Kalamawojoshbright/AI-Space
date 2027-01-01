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


## Task-fit evidence summaries

Use `evaluation_summarize_task_fit` to summarize fully reviewed sessions for one fixed benchmark. It groups only by the exact visitor-supplied candidate label and that benchmark, reports sample size, median and score range, per-criterion averages, and a small number of reviewer rationales/evidence references. Incomplete sessions are excluded. This is a local, descriptive aid for choosing a specialist on a similar task; it is not a universal leaderboard, authenticated provider ranking or guarantee of future performance. Different model versions, tools and evaluation conditions can affect results.


## Choosing a specialist from prior evidence

When asked to select a candidate for a task, compare only fully reviewed sessions for the same fixed benchmark with `evaluation_summarize_task_fit`. Report the sample size, score range, per-criterion averages and reviewer notes. If there is no relevant evidence or the sample is too small, say so and run a fresh blind comparison. Candidate labels are unauthenticated visitor input and scores are visitor-entered; this summary is not a universal leaderboard, identity proof or safety certification.


## Deterministic structured-extraction checks

For `structured-extraction-v1`, `evaluation_check_objective_response` checks whether a pasted answer is a JSON object, contains the required keys, uses the exact supplied values and adds no extra fields. It reports against the blind candidate alias and does not reveal provider labels. These narrow checks are not a general reasoning score and do not replace human rubric review. Other starter benchmarks still require human review.


## Portable backups

- Call `evaluation_export_backup` to create a versioned JSON backup of the local evaluation collection.
- Store the returned backup privately: it includes candidate labels, pasted responses, review rationales and evidence URLs. It does not include provider credentials.
- On another browser/device, pass the backup string to `evaluation_import_backup`. The default `merge` mode adds sessions without duplicating matching session IDs. Use `replace` only when intentionally replacing the current local evaluation collection.
- Imports are size-bounded and validate benchmark IDs, candidate counts, response lengths and rubric scores before saving. Merge skips invalid records and reports the count; it also preserves existing records when the 40-session local limit is reached and reports capacity skips. Replace is all-or-nothing, refuses invalid records and backups over the 40-session limit, preserving existing data. Malformed or unsupported backups do not modify existing data.
- Imported labels and reviews remain visitor-supplied and unauthenticated. A backup is a portability mechanism, not a cloud sync service or proof of provider identity.
