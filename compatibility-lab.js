// AI Space Compatibility Lab
// Produces an explainable integration-readiness assessment from declared constraints.
// It does not execute third-party code, perform a security audit, or certify compatibility.

const PROFILES = {
  fastmcp: {
    required: ["server-runtime", "mcp-transport"],
    optional: ["authentication", "tool-permissions"],
    risks: ["A reachable MCP endpoint is not authentication.", "Every exposed tool needs a least-privilege permission policy."],
    checks: ["Confirm the target runtime supports the chosen MCP transport.", "Test initialize, tools/list and one harmless read-only tool.", "Verify origin, authentication and per-tool authorization."]
  },
  "browser-use": {
    required: ["browser-runtime", "compute"],
    optional: ["secret-vault", "human-approval"],
    risks: ["Website content is untrusted input.", "Form submissions and clicks can create external side effects."],
    checks: ["Run in an isolated browser profile.", "Block private-network and local-file access.", "Require approval before submit, purchase, publish or account changes.", "Record navigation and action evidence."]
  },
  activepieces: {
    required: ["server-runtime", "persistent-storage"],
    optional: ["connector-credentials", "scheduler"],
    risks: ["Connectors may request broad account scopes.", "Self-hosting creates patching and operational duties."],
    checks: ["Review each connector's exact scopes.", "Store credentials outside browser storage.", "Test retries, duplicate events and revocation."]
  },
  langgraph: {
    required: ["server-runtime", "persistent-storage"],
    optional: ["queue", "human-approval"],
    risks: ["Long-running stateful workflows need durable execution infrastructure.", "Model calls and retries may incur usage costs."],
    checks: ["Prototype one short workflow before adopting a full runtime.", "Test checkpoint recovery and bounded retries.", "Add cancellation and human approval gates."]
  }
};

const KNOWN = Object.keys(PROFILES);
const normalize = value => String(value || "").toLowerCase().trim();

export function assessToolCompatibility(toolId, environment = {}) {
  const id = normalize(toolId);
  if (!KNOWN.includes(id)) {
    return { toolId: id, status: "unknown-tool", compatible: null, blockers: [], checks: [], message: "This tool is not in the current Tool Atlas compatibility profiles." };
  }
  const profile = PROFILES[id];
  const available = new Set(Array.isArray(environment.available) ? environment.available.map(normalize) : []);
  const missing = profile.required.filter(item => !available.has(item));
  const optionalMissing = profile.optional.filter(item => !available.has(item));
  const declared = environment.available !== undefined;
  return {
    toolId: id,
    status: declared ? (missing.length ? "blocked-by-declared-requirements" : "ready-for-isolated-prototype") : "needs-environment-inventory",
    compatible: declared ? missing.length === 0 : null,
    assessmentMethod: "declared-requirement matching; not an execution test or security audit",
    requiredCapabilities: [...profile.required],
    declaredCapabilities: [...available],
    missingRequirements: declared ? missing : [...profile.required],
    optionalCapabilitiesNotDeclared: optionalMissing,
    risks: [...profile.risks],
    validationPlan: [...profile.checks],
    evidenceRequired: ["Record exact tool version and source commit.", "Capture test command, environment and exit result.", "Store logs with secrets redacted.", "Have a reviewer inspect permissions and licence obligations."],
    adoptionDecision: "not-approved"
  };
}

export function listCompatibilityProfiles() {
  return { name: "AI Space Compatibility Lab", version: 1, profiles: KNOWN.map(toolId => ({ toolId, requiredCapabilities: [...PROFILES[toolId].required], optionalCapabilities: [...PROFILES[toolId].optional] })), policy: "Profiles create a test plan only. No project is automatically installed, executed, security-certified or approved." };
}
