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

test("streamed reasoning metadata is preserved for provider tool-call continuation", async () => {
  const originalFetch = globalThis.fetch;
  const events = [
    { choices: [{ delta: { reasoning_content: "Plan ", reasoning_details: [
      { type: "reasoning.text", id: "r1", index: 0, text: "keep " },
    ] } }] },
    { choices: [{ delta: { reasoning_content: "continued", reasoning_details: [
      { type: "reasoning.text", id: "r1", index: 0, text: "the full " },
    ] } }] },
    { choices: [{ delta: { reasoning_details: [
      { type: "reasoning.text", id: "r1", index: 0, text: "history" },
    ], tool_calls: [{
      index: 0,
      id: "call_noop",
      type: "function",
      function: { name: "noop", arguments: "{}" },
    }] }, finish_reason: "tool_calls" }] },
  ];
  globalThis.fetch = async () => new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n",
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );
  try {
    const client = new LlmClient({ baseUrl: "https://api.moonshot.ai/v1", apiKey: "test-key" });
    const result = await client.chat({
      model: "kimi-k3.1-pro",
      messages: [{ role: "user", content: "Use a tool." }],
      tools: [{
        type: "function",
        function: { name: "noop", description: "No-op", parameters: { type: "object", properties: {} } },
      }],
    });
    assert.equal(result.reasoningContent, "Plan continued");
    assert.equal(result.reasoningDetails[0].text, "keep the full history");
    assert.equal(result.toolCalls[0].id, "call_noop");
    assert.equal(result.finishReason, "tool_calls");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("an explicitly empty reasoning_details array is retained", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { reasoning_details: [] }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );
  try {
    const client = new LlmClient({ baseUrl: "https://api.deepseek.com", apiKey: "test-key" });
    const result = await client.chat({
      model: "deepseek-flash",
      messages: [{ role: "user", content: "Hello." }],
    });
    assert.deepEqual(result.reasoningDetails, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
