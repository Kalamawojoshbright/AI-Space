import { buildMissionTeamPlan } from "./mission-orchestrator.js";

const LIMITS = Object.freeze({ idea: 500, constraints: 1000, audience: 300, criteria: 500 });
const PROVIDER_SUGGESTIONS = Object.freeze(["gemini", "kimi", "claude", "deepseek", "grok"]);
const clean = (value, max) => String(value ?? "").trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, max);

function uniqueList(values, maxItems = 8, maxLength = 180) {
  if (values === undefined || values === null || values === "") return [];
  const list = Array.isArray(values) ? values : String(values).split(/[\n;,]/);
  const seen = new Set();
  return list.map(value => clean(value, maxLength)).filter(value => {
    const key = value.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, maxItems);
}

/**
 * Create an evidence-first project blueprint and a dependency-ordered team plan.
 * This is a planning operation only: it does not call AI providers, write files,
 * create a repository, or claim that any specialist has executed work.
 */
export function createProjectBlueprint({
  idea,
  constraints = [],
  targetUsers = "",
  successCriteria = []
} = {}) {
  const projectIdea = clean(idea, LIMITS.idea);
  if (projectIdea.length < 8) throw new Error("Describe the project idea in at least 8 characters.");

  const projectConstraints = uniqueList(constraints, 8, 180);
  const audience = clean(targetUsers, LIMITS.audience);
  const criteria = uniqueList(successCriteria, 8, 180);

  const assignments = [
    {
      title: "Research the problem and existing solutions",
      role: "researcher",
      provider: "gemini",
      expectedOutput: "A concise problem brief, user needs, competitor/tool scan, source links and unresolved assumptions."
    },
    {
      title: "Design product scope and technical architecture",
      role: "architect",
      provider: "kimi",
      dependsOn: [0],
      expectedOutput: "MVP scope, user flows, architecture, data boundaries, technology choices and implementation plan."
    },
    {
      title: "Build the smallest complete MVP",
      role: "builder",
      provider: "claude",
      dependsOn: [1],
      expectedOutput: "A working implementation on a feature branch, changed-file list and setup instructions."
    },
    {
      title: "Test functionality, security and accessibility",
      role: "tester",
      provider: "deepseek",
      dependsOn: [2],
      expectedOutput: "Reproducible test results, defects, security/privacy checks and device/browser limitations."
    },
    {
      title: "Review evidence and prepare a release candidate",
      role: "reviewer",
      provider: "grok",
      dependsOn: [3],
      expectedOutput: "Independent review findings, evidence links, known limitations and a release-readiness recommendation."
    }
  ];

  const missionPlan = buildMissionTeamPlan({
    goal: projectIdea,
    assignments
  });

  const stages = [
    { id: "discover", name: "Discover", taskId: "team-step-1", providerPreset: PROVIDER_SUGGESTIONS[0], exitGate: "Problem, target users and existing alternatives are documented with sources." },
    { id: "design", name: "Design", taskId: "team-step-2", providerPreset: PROVIDER_SUGGESTIONS[1], exitGate: "MVP scope, architecture, privacy boundaries and acceptance criteria are explicit." },
    { id: "build", name: "Build", taskId: "team-step-3", providerPreset: PROVIDER_SUGGESTIONS[2], exitGate: "A runnable MVP exists on a feature branch; no production release is implied." },
    { id: "verify", name: "Verify", taskId: "team-step-4", providerPreset: PROVIDER_SUGGESTIONS[3], exitGate: "Tests and security checks have reproducible results; failures remain visible." },
    { id: "release", name: "Review and release", taskId: "team-step-5", providerPreset: PROVIDER_SUGGESTIONS[4], exitGate: "A reviewer checks evidence and lists unresolved risks before any publishing action." }
  ];

  return {
    protocol: "ai-space-project-blueprint/v1",
    createdAt: new Date().toISOString(),
    status: "proposal-only",
    executionStarted: false,
    providerCallsMade: 0,
    externalWritesMade: 0,
    project: {
      idea: projectIdea,
      targetUsers: audience,
      constraints: projectConstraints,
      successCriteria: criteria
    },
    principles: [
      "Use the smallest useful MVP before expanding scope.",
      "Prefer free and open-source components, but inspect licences, maintenance and security before adoption.",
      "Keep provider credentials outside prompts, repository files and project artifacts.",
      "Do not mark work complete without a result summary and inspectable evidence.",
      "Require human approval before external writes, spending, deployment or public release."
    ],
    stages,
    providerStrategy: missionPlan.steps.map(step => ({
      taskId: step.id,
      role: step.role,
      providerPreset: step.providerPreset,
      connectionStatus: step.providerConnection,
      identityStatus: step.agentIdentity
    })),
    teamPlan: missionPlan,
    nextAction: "Review the project brief, then create a local team room. Provider assignments remain unconnected until independently verified."
  };
}

/** Validate a blueprint before converting it to a local team-room proposal. */
export function validateProjectBlueprint(blueprint) {
  if (!blueprint || typeof blueprint !== "object" || Array.isArray(blueprint)) {
    throw new Error("A project blueprint object is required.");
  }
  if (blueprint.protocol !== "ai-space-project-blueprint/v1" ||
      blueprint.status !== "proposal-only" ||
      blueprint.executionStarted !== false ||
      blueprint.providerCallsMade !== 0 ||
      blueprint.externalWritesMade !== 0) {
    throw new Error("Only an unstarted, proposal-only AI Space project blueprint is accepted.");
  }
  if (!blueprint.project || typeof blueprint.project.idea !== "string" ||
      blueprint.project.idea.length < 8 ||
      !Array.isArray(blueprint.stages) || blueprint.stages.length !== 5 ||
      !blueprint.teamPlan || blueprint.teamPlan.protocol !== "ai-space-team-plan/v1" ||
      blueprint.teamPlan.executionStarted !== false || blueprint.teamPlan.steps?.length !== 5) {
    throw new Error("The project blueprint is incomplete or has an invalid team plan.");
  }
  const expected = ["discover", "design", "build", "verify", "release"];
  if (blueprint.stages.some((stage, index) => stage.id !== expected[index] || stage.taskId !== "team-step-" + (index + 1) || stage.providerPreset !== PROVIDER_SUGGESTIONS[index])) {
    throw new Error("Project stages must preserve the approved dependency order.");
  }
  if (!Array.isArray(blueprint.providerStrategy) || blueprint.providerStrategy.length !== 5 ||
      blueprint.teamPlan.steps.some((step, index) =>
        step.providerPreset !== PROVIDER_SUGGESTIONS[index] ||
        step.providerConnection !== "not-verified" ||
        step.agentIdentity !== "unverified") ||
      blueprint.providerStrategy.some((item, index) =>
        item.taskId !== "team-step-" + (index + 1) ||
        item.providerPreset !== PROVIDER_SUGGESTIONS[index] ||
        item.connectionStatus !== "not-verified" ||
        item.identityStatus !== "unverified")) {
    throw new Error("Provider routing must preserve the five unverified specialist suggestions.");
  }
  return {
    valid: true,
    protocol: blueprint.protocol,
    stageCount: blueprint.stages.length,
    taskCount: blueprint.teamPlan.steps.length,
    providerCallsMade: 0,
    externalWritesMade: 0,
    status: "valid-proposal"
  };
}
