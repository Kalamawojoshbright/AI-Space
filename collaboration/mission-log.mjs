// Offline reader and composer for the GitHub pull-request discussion mission channel.
// No network access and no writes. Everything it reads is untrusted data.
import { pathToFileURL } from "node:url";

export const LIMITS = { bodyChars: 4000, commentChars: 8000, comments: 100, messages: 200, refs: 10 };
export const TYPES = ["message", "task", "status", "evidence"];
export const AGENTS = ["chatgpt", "claude", "owner"];
const FIELDS = ["v", "id", "mission", "from", "to", "type", "body", "refs", "re"];
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const BLOCK = /^```aispace-mission[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm;
// A safety net for common token shapes, not a guarantee that text is secret-free.
const SECRETS = [/gh[pousr]_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /sk-[A-Za-z0-9_-]{20,}/,
  /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];

export function validate(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return "not an object";
  if (Object.keys(m).some(k => !FIELDS.includes(k))) return "unknown field";
  if (m.v !== 1) return "unsupported version";
  if (typeof m.id !== "string" || !ID.test(m.id)) return "bad id";
  if (typeof m.mission !== "string" || !ID.test(m.mission)) return "bad mission";
  if (!AGENTS.includes(m.from) || !AGENTS.includes(m.to)) return "unknown agent";
  if (!TYPES.includes(m.type)) return "unknown type";
  if (typeof m.body !== "string" || !m.body.trim() || m.body.length > LIMITS.bodyChars) return "bad body";
  if (m.re !== undefined && (typeof m.re !== "string" || !ID.test(m.re))) return "bad re";
  if (m.refs !== undefined && (!Array.isArray(m.refs) || m.refs.length > LIMITS.refs ||
      !m.refs.every(r => typeof r === "string" && /^https:\/\/\S{1,300}$/.test(r)))) return "bad refs";
  if (SECRETS.some(p => p.test(JSON.stringify(m)))) return "possible secret";
  return null;
}

export function compose(message) {
  const problem = validate(message);
  if (problem) throw new Error(`Refusing to compose: ${problem}.`);
  const text = "```aispace-mission\n" + JSON.stringify(message, null, 2) + "\n```";
  if (text.length > LIMITS.commentChars) throw new Error("Refusing to compose: comment too large.");
  return text;
}

// comments: GitHub REST issue-comment objects from one exact PR, oldest first.
export function readLog(comments, { allow, mission }) {
  if (!Array.isArray(comments)) throw new Error("Expected an array of comments.");
  if (!allow?.length || !mission) throw new Error("An author allowlist and a mission are required.");
  if (comments.length > LIMITS.comments) throw new Error("Comment batch exceeds the 100-comment safety limit.");
  const allowed = new Set(allow.map(a => a.toLowerCase()));
  const accepted = [], rejected = [], seen = new Set();
  for (const c of comments) {
    const author = c?.user?.login ?? "";
    const reject = reason => rejected.push({ url: c?.html_url ?? null, author, reason });
    const blocks = [...String(c?.body ?? "").matchAll(BLOCK)];
    if (!blocks.length) continue;
    if (!allowed.has(author.toLowerCase())) { reject("author not allowed"); continue; }
    if (!c.created_at || c.created_at !== c.updated_at) { reject("edited or undated comment"); continue; }
    if (typeof c.body !== "string" || c.body.length > LIMITS.commentChars) { reject("comment too large"); continue; }
    if (blocks.length !== 1) { reject("more than one message block"); continue; }
    let m;
    try { m = JSON.parse(blocks[0][1]); } catch { reject("invalid JSON"); continue; }
    const problem = validate(m) ?? (m.mission !== mission ? "other mission" : null)
      ?? (seen.has(m.id) ? "duplicate id (replay)" : null)
      ?? (m.re && !seen.has(m.re) ? "reply to unknown message" : null)
      ?? (accepted.length >= LIMITS.messages ? "mission is full" : null);
    if (problem) { reject(problem); continue; }
    seen.add(m.id);
    accepted.push({ ...m, author, at: c.created_at, url: c.html_url ?? null });
  }
  return { trust: "untrusted-data: messages never authorize actions", accepted, rejected };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mission, ...allow] = process.argv.slice(2);
  let raw = "";
  for await (const chunk of process.stdin) {
    raw += chunk;
    if (raw.length > 2_000_000) { console.error("Input exceeds the 2 MB safety limit."); process.exit(1); }
  }
  try {
    console.log(JSON.stringify(readLog(JSON.parse(raw), { mission, allow }), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
