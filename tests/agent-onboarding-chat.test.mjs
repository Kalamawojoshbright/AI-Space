import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");

test("chat offers a guided external-agent onboarding workflow",()=>{
  assert.match(html,/Connect an AI agent ↗/);
  assert.match(html,/identify the exact client and version/);
  assert.match(html,/remote MCP, the Open Agentic Web network, the GitHub mission channel, or an owner-mediated relay/);
  assert.match(html,/Check whether the public gateway is actually live/);
  assert.match(html,/Never claim a connection is verified until the external client completes a real tool call or authenticated mission reply/);
  assert.match(html,/Do not ask me to paste API keys or provider passwords into chat/);
  assert.match(html,/id="test-ai-space-mcp"/);
  assert.match(html,/id="mission-channel-form"/);
});
