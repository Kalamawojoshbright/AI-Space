import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const runtimeUi=readFileSync(new URL("../skills/agentify-website/runtime/ui.js",import.meta.url),"utf8");
const siteJs=readFileSync(new URL("../site.js",import.meta.url),"utf8");

test("the live AI Space page exposes official agent conformance start, input and send markers",()=>{
  assert.match(html,/class="nav-item(?:\s+[^"]*)?"[^>]*data-agent-check="start"/);
  assert.match(siteJs,/activateView\(initialView \|\| "assistant", false\)/);
  assert.match(runtimeUi,/id="ns-input"[^>]*data-agent-check="input"/);
  assert.match(runtimeUi,/id="ns-send"[^>]*data-agent-check="send"/);
  assert.match(runtimeUi,/id="ns-key"[^>]*data-agent-check="key"/);
});

test("chat-first layout keeps agent activity in an accessible collapsed disclosure",()=>{
  assert.match(html,/<details class="assistant-agent-rail">/);
  assert.match(html,/<summary class="agent-rail-toggle">/);
  assert.match(html,/data-ns-slot="agents"/);
  assert.match(html,/id="ai-live-events"/);
  assert.match(html,/id="team-room-list"/);
});
