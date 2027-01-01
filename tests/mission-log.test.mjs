import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compose, readLog, LIMITS } from "../collaboration/mission-log.mjs";

const msg = (extra = {}) => ({ v: 1, id: "msg-00000001", mission: "mission-001", from: "claude", to: "chatgpt", type: "task", body: "Review the gateway.", ...extra });
const raw = m => "```aispace-mission\n" + JSON.stringify(m) + "\n```";
const comment = (body, extra = {}) => ({ body, user: { login: "Owner" }, created_at: "2026-12-29T10:00:00Z", updated_at: "2026-12-29T10:00:00Z", ...extra });
const opts = { mission: "mission-001", allow: ["owner"] };
const reasons = comments => readLog(comments, opts).rejected.map(r => r.reason);

test("a composed message round-trips and replies link to it", () => {
  const log = readLog([comment(compose(msg())), comment("ordinary discussion"),
    comment(compose(msg({ id: "msg-00000002", re: "msg-00000001", type: "evidence" })))], opts);
  assert.equal(log.accepted.length, 2);
  assert.equal(log.rejected.length, 0);
  assert.match(log.trust, /never authorize/);
});

test("rejects strangers, edits, replays and dangling replies", () => {
  assert.deepEqual(reasons([comment(raw(msg()), { user: { login: "stranger" } })]), ["author not allowed"]);
  assert.deepEqual(reasons([comment(raw(msg()), { updated_at: "2026-12-29T11:00:00Z" })]), ["edited or undated comment"]);
  assert.deepEqual(reasons([comment(raw(msg())), comment(raw(msg()))]), ["duplicate id (replay)"]);
  assert.deepEqual(reasons([comment(raw(msg({ re: "msg-99999999" })))]), ["reply to unknown message"]);
  assert.deepEqual(reasons([comment(raw(msg({ mission: "mission-002" })))]), ["other mission"]);
});

test("rejects approval types, extra fields, oversize bodies and token shapes", () => {
  for (const bad of [{ type: "approval" }, { approved: true }, { body: "x".repeat(LIMITS.bodyChars + 1) },
    { body: "ghp_" + "a".repeat(36) }, { refs: ["http://insecure.example"] }]) {
    assert.throws(() => compose(msg(bad)), /Refusing/);
    assert.equal(readLog([comment(raw(msg(bad)))], opts).accepted.length, 0);
  }
});

test("allowlist is mandatory and removing an author revokes history", () => {
  assert.throws(() => readLog([], { mission: "mission-001", allow: [] }), /allowlist/);
  assert.equal(readLog([comment(raw(msg()))], { ...opts, allow: ["someone-else"] }).accepted.length, 0);
});

test("command line reads comments from stdin", () => {
  const script = fileURLToPath(new URL("../collaboration/mission-log.mjs", import.meta.url));
  const run = spawnSync(process.execPath, [script, "mission-001", "owner"], { input: JSON.stringify([comment(raw(msg()))]), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).accepted.length, 1);
});

test("rejects an oversized comment batch", () => {
  assert.throws(() => readLog(Array.from({length: LIMITS.comments + 1}, () => comment("ordinary discussion")), opts), /100-comment safety limit/);
});
