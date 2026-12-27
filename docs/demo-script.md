# AI Space — 90-second competition demo

## Recording setup

- Open the production website on a clean browser tab.
- Use portrait or landscape consistently; landscape is better for the dashboard and agent cards.
- Do not show an API key, private browser storage, or account details.
- Keep the demo under 2 minutes. Record one continuous walkthrough if possible.

## Script and shot list

| Time | Screen action | Narration |
|---|---|---|
| 0–10 s | Open the Overview dashboard. | "AI Space is an evidence-first gateway to the Open Agentic Web. It helps people discover agents, inspect what they publish and make better-informed connection decisions." |
| 10–25 s | Open Discover. Show the live directory status, search and network filter. Enter a task in the task-matching panel. | "Instead of browsing names only, describe a task. AI Space compares it with community descriptions and shows the exact matching words. This is candidate discovery, not a performance score." |
| 25–45 s | Choose a candidate and tap Inspect. Show the manifest and network checks. | "The inspector reads public manifests and network files, checks their structure and reports what was actually readable. It does not pretend that a static file proves an agent is safe or capable." |
| 45–55 s | Show Recent inspections and Download JSON report. | "The last ten reports stay in this browser, and evidence can be reopened or exported." |
| 55–70 s | Open AI Workspace. Show provider settings without exposing a key. | "Visitors bring their own model provider and key. Their credentials are not published in AI Space's public files." |
| 70–85 s | Show public manifest, network file and bridge action definition or the conformance report. | "AI Space also publishes a read-only bridge so other agentic websites can request public discovery and inspection actions, with cross-site consent handled by the Open Agentic Web runtime." |
| 85–90 s | Return to Overview and close on the AI Space title. | "Discover. Inspect. Connect—with evidence before trust." |

## Demo honesty checklist

- Show the live-directory indicator only if it says the live source loaded. Otherwise explain that the bundled snapshot was used.
- Call task matches "keyword matches" or "candidates", never verified recommendations.
- Call inspection a static check, never a safety certification.
- Do not claim AI Space has executed a partner agent unless the runtime visibly completed that call.
- Do not show an API key during recording.
- Use the production site after its latest Cloudflare deployment is confirmed.
