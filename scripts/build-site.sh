#!/usr/bin/env bash
set -euo pipefail

node --version
node --check site.js
node --check site-actions.js
node --check agent-audit.js
node --test tests/*.test.mjs

node skills/agentify-website/scripts/build_network.mjs ai_space.hocon \
  --manifest agent-manifest.json \
  --runtime skills/agentify-website/runtime

node skills/agentify-website/scripts/build_network.mjs ai_space.hocon \
  --manifest agent-manifest.json \
  --runtime skills/agentify-website/runtime \
  --check

rm -rf _site
mkdir -p _site/runtime _site/docs
cp index.html styles.css site.js site-actions.js agent-audit.js agent-manifest.json links.json ai_space.network.json agent-mcp.json _headers _site/
cp -R skills/agentify-website/runtime/. _site/runtime/
cp -R bridge _site/bridge
cp -R .well-known _site/.well-known
cp docs/agentic_websites.md _site/docs/agentic_websites.md
touch _site/.nojekyll

echo "AI Space static site built successfully in _site/"
