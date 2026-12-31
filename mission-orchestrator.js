const ROLES = new Set(["architect","researcher","builder","reviewer","tester"]);
const PROVIDERS = new Set(["none","gemini","claude","deepseek","kimi","grok","other"]);

function clean(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

/**
 * Build a dependency-ordered collaboration plan.
 * This creates a proposal only: it does not contact providers, dispatch work,
 * or assert that a role is an independently authenticated agent.
 */
export function buildMissionTeamPlan({ goal, assignments } = {}) {
  const cleanGoal = clean(goal, 500);
  if (cleanGoal.length < 3) throw new Error("A collaboration goal must contain at least 3 characters.");
  if (!Array.isArray(assignments) || assignments.length < 2 || assignments.length > 12) {
    throw new Error("A team plan must contain between 2 and 12 assignments.");
  }

  const seen = new Set();
  const steps = assignments.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Each assignment must be an object.");
    const title = clean(item.title, 160);
    const role = clean(item.role, 32).toLowerCase();
    const provider = clean(item.provider || "none", 32).toLowerCase();
    const expectedOutput = clean(item.expectedOutput, 240);
    const dependencies = item.dependsOn === undefined ? (index ? [index - 1] : []) : item.dependsOn;
    if (!title || !expectedOutput) throw new Error("Every assignment needs a title and expected output.");
    if (!ROLES.has(role)) throw new Error("Unsupported specialist role: " + role);
    if (!PROVIDERS.has(provider)) throw new Error("Unsupported provider preset: " + provider);
    if (!Array.isArray(dependencies) || dependencies.length > 11) throw new Error("Dependencies must be an array of earlier step indexes.");
    const normalized = [...new Set(dependencies)];
    if (normalized.some(dep => !Number.isInteger(dep) || dep < 0 || dep >= index)) {
      throw new Error("Dependencies must reference earlier steps; forward references and cycles are not allowed.");
    }
    const key = title.toLowerCase();
    if (seen.has(key)) throw new Error("Assignment titles must be unique.");
    seen.add(key);
    return {
      step: index + 1,
      id: "team-step-" + (index + 1),
      title,
      role,
      providerPreset: provider,
      providerConnection: provider === "none" ? "not-selected" : "not-verified",
      agentIdentity: "unverified",
      attribution: "planned-specialist-role",
      dependsOn: normalized.map(dep => "team-step-" + (dep + 1)),
      expectedOutput
    };
  });

  return {
    protocol: "ai-space-team-plan/v1",
    goal: cleanGoal,
    status: "proposal-only",
    executionStarted: false,
    independentAgentsVerified: 0,
    steps,
    handoffPolicy: "A downstream step may use only outputs explicitly recorded by completed dependencies. Each handoff must retain the source step ID and evidence references.",
    providerPolicy: "Provider presets are routing preferences, not proof of connection or provider identity. No provider is contacted by creating this plan.",
    permissionPolicy: "Before any tool call or external write, use mission preflight and obtain the required runtime and visitor approvals."
  };
}

import { createTeamRoom, assignTeamTask, postTeamMessage } from "./team-store.js";

/**
 * Materialize a reviewed proposal as a browser-local team room and pending tasks.
 * This is an explicit board-creation operation, not agent dispatch or execution.
 */
export function createMissionTeamRoom(plan) {
  if (!plan || plan.protocol !== "ai-space-team-plan/v1" || plan.status !== "proposal-only" ||
      plan.executionStarted !== false || !Array.isArray(plan.steps) || plan.steps.length < 2 || plan.steps.length > 12) {
    throw new Error("A valid, unstarted AI Space team plan is required.");
  }
  const room = createTeamRoom(plan.goal);
  if (!room) throw new Error("Could not create a local team room. Check browser storage and room limits.");
  const created = [];
  const taskIds = new Map();
  for (const step of plan.steps) {
    const dependencyTaskIds = (step.dependsOn || []).map(dependency => taskIds.get(dependency));
    if (dependencyTaskIds.some(taskId => !taskId)) throw new Error("A dependency does not reference an earlier planned task.");
    const description = [
      "Expected output: " + step.expectedOutput,
      "Plan step: " + step.id,
      "Provider preset: " + (step.providerPreset || "none") + " (connection " + (step.providerConnection || "not-verified") + ")",
      "Dependencies: " + (step.dependsOn?.join(", ") || "none"),
      "Handoff rule: the team board blocks this task from starting until every dependency is completed."
    ].join("\n");
    const task = assignTeamTask(room.id, step.title, description, step.role, dependencyTaskIds);
    if (!task) throw new Error("Could not add planned task " + step.id + " to the team room.");
    taskIds.set(step.id, task.id);
    created.push({ planStepId:step.id, taskId:task.id, dependsOn:dependencyTaskIds, role:step.role, status:task.status });
  }
  postTeamMessage(room.id,"coordinator","plan-created",
    "A specialist work plan was added. Tasks are pending; no external provider was contacted and no task has started. Complete dependencies and record evidence before downstream handoffs.");
  return {
    roomId:room.id,
    goal:room.goal,
    status:"room-created-tasks-pending",
    dispatchStarted:false,
    externalProvidersContacted:0,
    tasks:created
  };
}
