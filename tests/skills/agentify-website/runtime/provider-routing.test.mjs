import assert from "node:assert/strict";
import test from "node:test";
import { LlmClient } from "../../../../skills/agentify-website/runtime/llm.js";

async function captureRequest(baseUrl, model) {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, init) => {
    captured = { url, body: JSON.parse(init.body) };
    const event = {
      model,
      choices: [{ delta: { content: "OK" }, finish_reason: "stop" }],
    };
    return new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  };
  try {
    const client = new LlmClient({ baseUrl, apiKey: "test-key" });
    await client.chat({
      model,
      messages: [{ role: "user", content: "Say OK." }],
      tools: [{
        type: "function",
        function: { name: "noop", description: "No-op", parameters: { type: "object", properties: {} } },
      }],
    });
    return captured;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("DeepSeek tool requests explicitly disable thinking until reasoning round-trip is supported", async () => {
  const request = await captureRequest("https://api.deepseek.com", "deepseek-flash");
  assert.equal(request.url, "https://api.deepseek.com/chat/completions");
  assert.deepEqual(request.body.thinking, { type: "disabled" });
  assert.equal(request.body.tool_choice, "auto");
});

test("other OpenAI-compatible providers do not receive DeepSeek-specific parameters", async () => {
  const request = await captureRequest("https://api.moonshot.ai/v1", "kimi-k3.1-pro");
  assert.equal("thinking" in request.body, false);
  assert.equal(request.body.tool_choice, "auto");
});
