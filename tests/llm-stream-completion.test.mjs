import test from "node:test";
import assert from "node:assert/strict";
import { LlmClient } from "../skills/agentify-website/runtime/llm.js";

function response(...events) {
  const body = events.map((event) => `data: ${typeof event === "string" ? event : JSON.stringify(event)}\n\n`).join("");
  return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
}

async function read(...events) {
  const client = new LlmClient({ baseUrl: "https://example.test/v1", apiKey: "test" });
  return client._readSse(response(...events), () => {}, null);
}

test("accepts a normal finish_reason even without [DONE]", async () => {
  const result = await read({ choices: [{ delta: { content: "hello" }, finish_reason: "stop" }] });
  assert.equal(result.content, "hello");
  assert.equal(result.finishReason, "stop");
});

test("accepts the [DONE] terminal marker when finish_reason is omitted", async () => {
  const result = await read({ choices: [{ delta: { content: "hello" } }] }, "[DONE]");
  assert.equal(result.content, "hello");
  assert.equal(result.finishReason, null);
});

test("rejects a stream that closes without either completion signal", async () => {
  await assert.rejects(() => read({ choices: [{ delta: { content: "partial" } }] }), /ended before a completion signal/);
});

test("rejects provider error events instead of returning partial content", async () => {
  await assert.rejects(
    () => read({ choices: [{ delta: { content: "partial" } }] }, { error: { message: "upstream failed" } }),
    /provider reported an error/,
  );
});

test("preserves tool calls when a compatible provider labels the finish reason stop", async () => {
  const result = await read({
    choices: [{
      delta: { tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "lookup", arguments: "{}" } }] },
      finish_reason: "stop",
    }],
  });
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0].function.name, "lookup");
});

test("preserves streamed reasoning metadata through a terminal marker", async () => {
  const result = await read({
    choices: [{ delta: { reasoning_content: "think", reasoning_details: [{ index: 0, type: "reasoning.text", text: "trace" }] } }],
  }, "[DONE]");
  assert.equal(result.reasoningContent, "think");
  assert.equal(result.reasoningDetails[0].text, "trace");
});

test("accepts a final SSE data line without a trailing newline", async () => {
  const client = new LlmClient({ baseUrl: "https://example.test/v1", apiKey: "test" });
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}'));
      controller.close();
    },
  });
  const result = await client._readSse(new Response(body), () => {}, null);
  assert.equal(result.content, "ok");
});
