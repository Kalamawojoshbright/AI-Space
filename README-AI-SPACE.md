# AI Space

AI Space is an evidence-first discovery website for the Open Agentic Web.

## Current milestone

- Loads the community contributed-agent directory from \`docs/agentic_websites.md\`.
- Lets visitors search the directory.
- Inspects public HTTPS \`agent-manifest.json\` and declared network JSON files from the visitor's browser.
- Reports structural evidence and clearly states what has not been tested.
- Includes the official Open Agentic Web browser runtime and a BYOK chat assistant.
- Uses read-only actions only; it does not execute third-party agents in this milestone.

## Build the network

Requires Node.js 22 or newer:

\`\`\`sh
node skills/agentify-website/scripts/build_network.mjs ai_space.hocon --manifest agent-manifest.json
node skills/agentify-website/scripts/build_network.mjs ai_space.hocon --manifest agent-manifest.json --check
\`\`\`

## Local preview

Serve the repository with the official server so the public artifacts have the right CORS headers:

\`\`\`sh
node skills/agentify-website/scripts/serve_site.mjs . --port 8080
\`\`\`

Open the local address printed by the server.

## Deployment

The GitHub Actions workflow builds the network, copies the official runtime unchanged into the deployment folder, and publishes the site with GitHub Pages.

After enabling GitHub Pages with **GitHub Actions** as its source, each push to \`main\` deploys the site.

## Evidence boundaries

Static inspection checks browser readability, manifest structure, network JSON parsing, front-agent presence and declared peer policy. It does not execute a network, test an agent's task performance, certify safety, verify publisher identity or guarantee availability.
