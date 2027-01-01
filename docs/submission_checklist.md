# Open Agentic Web Challenge — AI Space submission checklist

**Submission deadline:** 11 January 2027, 16:00 UTC (19:00 East Africa Time).  
**Live project:** https://ai-space-6xp.pages.dev/  
**Repository:** https://github.com/Kalamawojoshbright/AI-Space

## Stage 1 — mandatory conformance

- [x] Public agent manifest and network files are accessible.
- [x] Browser runtime loads and the front agent starts.
- [x] Website actions are registered and callable.
- [x] Agent Customs is pre-allowed; additional peers are admitted only through a visitor-entered HTTPS link prompt and per-call consent.
- [x] Community agent link slots persist locally and can be forgotten by the visitor.
- [x] Consent appears before an external partner request.
- [x] Declining consent sends no partner request.
- [x] Official Stage 1 conformance: PASS on 27 December 2026 against the production site ([report and run](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/52176581314)). The checker skipped its real model request because no conformance provider key was configured; the visitor-key test path was exercised.
- [ ] Run one real model request with a visitor-configured provider key.
- [ ] Complete one visitor-approved Agent Customs review of a public network and verify the returned assessment.
- [ ] Install the desktop browser extension in a compatible browser; authorize Google and one ordinary website; test search, page reading and same-origin navigation.
- [ ] Install the Android companion APK on a real phone; verify the native bridge, per-origin permission prompt, page reading, same-origin navigation and Reset control.
- [ ] Connect GitHub with a fine-grained token; create a feature branch, commit a small multi-file change after confirmation and verify the Actions result.
- [ ] Connect a trusted HTTPS MCP server, inspect its published tool schemas, and verify that an MCP call requires a runtime confirmation card.
- [ ] Find a community agent, enter its public network URL through the link prompt, approve one call and verify the response.
- [x] Re-run official Stage 1 conformance on the latest production deployment (1 January 2027): PASS; [workflow run](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53143847817). The report explicitly skipped the real model request because no conformance key was configured.
- [x] Re-run the public conformance workflow against the latest production deployment after the 1 January 2027 release.
- [x] Re-run the public conformance workflow after the 1 January 2027 production release; [run #53204778049](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53204778049) passed against the production build.
- [x] Re-run the public conformance workflow after the 1 January 2027 production release; [run #53204778049](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53204778049) passed against the production build.
- [ ] Re-run the public conformance workflow after the next production code change or code freeze.

The automated Stage 1 check passed on the latest production deployment (commit a8a06f3) on 1 January 2027. The report skipped its real model request because no conformance API key was configured. A passing conformance report is not a substitute for live model and partner tests.

## Project creation and multi-AI collaboration

- [x] Project Factory generates a five-stage project plan and local specialist team room.
- [x] Project Factory includes an editable sample project preset for the competition demo; loading it only fills local form fields.
- [x] Multi-AI routing presets assign Gemini, Kimi, Claude, DeepSeek and Grok to distinct suggested roles; all provider connections remain marked unverified.
- [x] One-tap specialist handoff opens the allowlisted suggested provider chat while copying the task-bound prompt; responses remain unverified until reviewed.
- [ ] Complete a real end-to-end manual handoff to at least two different AI providers and verify the returned evidence. This remains the next practical integration demonstration.
- [x] Deploy the public MCP gateway and pass both live post-deployment verifiers on 1 January 2027; [deployment run #53205061427](https://github.com/Kalamawojoshbright/AI-Space/actions/runs/53205061427) confirms the direct HTTP checks and official MCP SDK interoperability.
- [ ] Complete a real Claude remote-MCP client handshake and a separate end-to-end manual handoff to at least two AI providers; a successful server-side SDK test does not count as a provider connection.

## Stage 2 — judging criteria

The challenge evaluates these four criteria equally:

| Criterion | What AI Space should demonstrate |
|---|---|
| Technological implementation | A conforming agentic website, live browser runtime, public network, discovery and inspection actions, permission-scoped browser companion, GitHub software builder, visitor-directed agent links and consent-gated partner calls. |
| Design | A coherent journey: discover → match → inspect → browse authorized sites → collaborate → build → verify → learn. |
| Potential impact | Help independent developers discover specialists, browse the web with controlled agent access, build software and make better-informed decisions before connecting agents. |
| Quality of idea | A first-person, two-agent AI that can discover agents, delegate software implementation to a specialist Builder, use browser and GitHub tools, consult visitor-selected peers, verify work and improve from user-controlled local history. |

## Required Devpost materials

- [ ] Public website URL: https://ai-space-6xp.pages.dev/
- [ ] Text description explaining the problem, intended audience, functionality and limitations.
- [ ] At least one screenshot of the live website.
- [ ] A public YouTube demo video shorter than two minutes.
- [ ] The entrant must personally explain the project in the video. Do not use an AI-generated narrator in place of the entrant.
- [ ] The video must show the project running in a browser.
- [ ] Avoid third-party trademarks and copyrighted music/material unless permission is available.
- [ ] Keep the project available, free to access and testable throughout judging.
- [ ] Explain significant work completed during the submission period if any parts existed before it.

## Recommended 100–110 second demo sequence

1. **0–10 seconds — the problem:** agents are hard to discover, websites are difficult for agents to operate safely, and AI coding tools need access to real projects.
2. **10–24 seconds — discovery:** refresh the directory, enter a task and show evidence behind candidate matches.
3. **24–36 seconds — inspection:** inspect a public network and show its manifest and peer policy.
4. **36–50 seconds — browser:** use the installed companion to search Google or read an authorized website.
5. **50–68 seconds — builder:** show a GitHub repository, feature branch, confirmed multi-file commit and successful Actions run.
6. **68–84 seconds — collaboration:** connect a community agent or show a real Agent Customs review after consent. Never use a mock response.
7. **84–95 seconds — learning and impact:** show local memory controls and explain who benefits.

The entrant should speak naturally and demonstrate the real browser. Keep the narration factual: do not call static inspection a safety certification or claim an agent performed work that was not demonstrated.

## Final release checks

- [ ] Test the main AI Space website on a phone and desktop browser; test the optional Browser Companion in a compatible Chromium browser.
- [ ] Confirm the model provider works with the entrant's own key.
- [ ] Confirm a successful partner call after explicit consent.
- [ ] Confirm a declined partner request sends nothing.
- [ ] Check all visible links and downloadable reports.
- [ ] Confirm local memory export, preference toggles and clear-all work.
- [ ] Confirm GitHub writes are restricted to feature branches and require confirmation.
- [ ] Confirm the browser companion refuses unapproved origins and only reads authorized pages.
- [ ] Confirm a community agent is not contacted until the visitor enters its URL and approves the runtime consent card.
- [ ] Check that no API key or private prompt is present in screenshots, video or repository files.
- [ ] Freeze the code, run build and Stage 1 conformance, then capture screenshots and record the demo.
- [ ] Submit on Devpost before the deadline; do not wait until the final minutes.
