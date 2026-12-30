#!/usr/bin/env bash
set -euo pipefail

node --version
node --check site.js
node --check site-actions.js
node --check agent-audit.js
node --check memory-store.js
node --check team-store.js
node --check github-tools.js
node --check browser-tools.js
node --check mcp-tools.js
node --check browser-extension/service-worker.js
node --check browser-extension/popup.js
node --check browser-extension/bridge.js
node --check scripts/watch-directory.mjs
# Discover top-level and nested suites (Node 22 treats a directory argument as a file).
mapfile -t TEST_FILES < <(find tests -type f -name '*.test.mjs' -print | sort)
if (("${#TEST_FILES[@]}" == 0)); then
  echo "No test files found under tests/." >&2
  exit 1
fi
node --test "${TEST_FILES[@]}"

PARTNER_NETWORK_URL="https://montbaga.github.io/agent-customs/agent_customs"
node skills/agentify-website/scripts/check_partner.mjs "$PARTNER_NETWORK_URL" --origin https://ai-space-6xp.pages.dev

node skills/agentify-website/scripts/build_network.mjs ai_space.hocon \
  --manifest agent-manifest.json \
  --runtime skills/agentify-website/runtime

node skills/agentify-website/scripts/build_network.mjs ai_space.hocon \
  --manifest agent-manifest.json \
  --runtime skills/agentify-website/runtime \
  --check

rm -rf _site
mkdir -p _site/runtime _site/docs
cp index.html styles.css site.js site-actions.js agent-audit.js memory-store.js github-tools.js browser-tools.js mcp-tools.js team-store.js agent-manifest.json links.json ai_space.network.json agent-mcp.json _headers _site/
cp -R skills/agentify-website/runtime/. _site/runtime/
node --input-type=module -e "await import('./_site/site-actions.js'); console.log('Production action module graph resolved.');"
cp -R bridge _site/bridge
cp -R .well-known _site/.well-known
cp docs/agentic_websites.md _site/docs/agentic_websites.md
touch _site/.nojekyll

BUILD_SHA="${CF_PAGES_COMMIT_SHA:-${GITHUB_SHA:-$(git rev-parse HEAD)}}"
BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf '{"commit":"%s","built_at":"%s"}\n' "$BUILD_SHA" "$BUILD_TIME" > _site/build-info.json

echo "AI Space production bundle validated and staged in _site/ at $BUILD_SHA"
