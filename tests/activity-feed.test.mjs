import assert from "node:assert/strict";
import test from "node:test";
import { activityEventView } from "../skills/agentify-website/runtime/ui.js";

test("activity feed presents actual tool start and completion as one lifecycle", () => {
  const start = activityEventView({ kind: "tool", phase: "start", tool: "search_web", toolKind: "browser" });
  const end = activityEventView({ kind: "tool", phase: "end", status: "ok", tool: "search_web", resultPreview: "Found three useful pages." });
  assert.equal(start.title, "Using tool: search_web");
  assert.equal(start.state, "running");
  assert.equal(end.title, "Tool returned: search_web");
  assert.equal(end.state, "done");
  assert.equal(end.detail, "Found three useful pages.");
});

test("activity feed marks tool errors honestly", () => {
  const event = activityEventView({ kind: "tool", phase: "end", status: "error", tool: "browser", error: "blocked" });
  assert.equal(event.state, "error");
});

test("activity feed ignores unrecognized events and never shows streamed prompt text", () => {
  assert.equal(activityEventView({ kind: "private_prompt", phase: "note", text: "secret" }), null);
  assert.equal(activityEventView({ kind: "model_call", phase: "update", text: "private stream chunk" }).detail, undefined);
});

test("activity feed bounds result detail and never exposes tool arguments", () => {
  const event = activityEventView({ kind: "tool", phase: "end", status: "ok", tool: "lookup", args: { token: "secret" }, resultPreview: "x".repeat(500) });
  assert.equal(event.detail.length, 150);
  assert.equal(JSON.stringify(event).includes("secret"), false);
});

test("activity feed records permission decisions", () => {
  const event = activityEventView({ kind: "consent", phase: "note", decision: "declined", peerOrigin: "example.org" });
  assert.equal(event.title, "Permission decision");
  assert.equal(event.state, "done");
  assert.equal(event.detail, "Decision: declined");
});
