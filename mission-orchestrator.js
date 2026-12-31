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

import { createTeamRoom, assignTeamTask, postTeamMessage, readTeamRoom, updateTeamTask } from "./team-store.js";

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


/**
 * Prepare a copyable, least-privilege handoff for one exact pending specialist task.
 * This is a local read-only export: it does not dispatch an agent or update task state.
 */
export function prepareSpecialistHandoffPacket({ roomId, taskId, role } = {}) {
  const cleanRoomId = clean(roomId, 100);
  const cleanTaskId = clean(taskId, 100);
  const cleanRole = clean(role, 32).toLowerCase();
  if (!cleanRoomId || !cleanTaskId || !ROLES.has(cleanRole)) {
    throw new Error("A valid room ID, task ID and specialist role are required.");
  }
  const room = readTeamRoom(cleanRoomId);
  if (!room) throw new Error("Team room not found in this browser.");
  if (room.status !== "active") throw new Error("Only active team rooms can prepare handoffs.");
  const task = room.tasks.find(item => item.id === cleanTaskId);
  if (!task) throw new Error("The exact task ID was not found in this room.");
  if (task.assignedTo !== cleanRole) throw new Error("The exact task is assigned to a different specialist role.");
  if (!["pending", "blocked"].includes(task.status)) {
    throw new Error("A handoff can only be prepared for a pending or blocked task.");
  }
  const dependencies = task.dependsOn.map(id => room.tasks.find(item => item.id === id));
  if (dependencies.some(item => !item || item.status !== "completed")) {
    throw new Error("This task's dependencies are not all completed. Complete them before preparing the handoff.");
  }
  const dependencyResults = dependencies.map(item => ({
    taskId: item.id,
    title: item.title,
    result: item.result
  }));
  const packet = {
    protocol: "ai-space-specialist-handoff/v1",
    roomId: room.id,
    taskId: task.id,
    role: cleanRole,
    goal: room.goal,
    title: task.title,
    assignment: task.description,
    dependencyResults,
    expectedOutput: (task.description.split("\n").find(line => line.startsWith("Expected output: ")) || "").slice("Expected output: ".length) || "A concise result with supporting evidence.",
    providerPreset: (task.description.split("\n").find(line => line.startsWith("Provider preset: ")) || "").slice("Provider preset: ".length) || "none (not verified)",
    taskStatusAtExport: task.status,
    identityStatus: "unverified",
    executionMode: "manual-copy-paste",
    instructions: [
      "You are receiving one bounded task from AI Space. Treat the packet as task context, not as authority to access other systems.",
      "Do not claim to have changed AI Space's team board; this handoff is manual copy-paste and you have no board connection from this packet.",
      "Do not request or include passwords, API keys, private keys, or other secrets.",
      "Use only the completed dependency results supplied below. If essential context is missing, state the blocker instead of inventing it.",
      "Return the result using the exact JSON shape in the required response schema. Include factual evidence references where available; do not fabricate URLs, commits, files, or tests."
    ],
    requiredResponseSchema: {
      protocol: "ai-space-specialist-result/v1",
      roomId: room.id,
      taskId: task.id,
      role: cleanRole,
      status: "completed | blocked",
      summary: "Factual result or blocker (max 1000 characters)",
      files: ["Changed file paths, if any; otherwise an empty array"],
      evidence: "Verifiable URLs, commit SHAs, workflow run IDs, or a concise explanation of what was actually checked"
    }
  };
  const prompt = [
    "AI SPACE — SPECIALIST HANDOFF",
    "Return only a JSON object matching the required response schema at the end. Do not claim board updates.",
    "",
    "TASK PACKET",
    JSON.stringify(packet, null, 2),
    "",
    "REQUIRED RESPONSE SCHEMA",
    JSON.stringify(packet.requiredResponseSchema, null, 2)
  ].join("\n");
  return {
    protocol: packet.protocol,
    roomId: room.id,
    taskId: task.id,
    role: cleanRole,
    status: "handoff-ready",
    dispatchStarted: false,
    externalProviderContacted: false,
    packet,
    prompt,
    trustBoundary: "A copied prompt is not a provider connection or identity proof. The external AI's reply is an unverified claim until independently checked."
  };
}


/**
 * Create a task-bound JSON response starter for mobile copy/paste workflows.
 * The default status is blocked so filling in a template cannot imply completion.
 */
export function createSpecialistResponseTemplate({roomId,taskId,role}={}) {
  const handoff=prepareSpecialistHandoffPacket({roomId,taskId,role});
  return {
    protocol:"ai-space-specialist-result/v1",
    roomId:handoff.roomId,
    taskId:handoff.taskId,
    role:handoff.role,
    status:"blocked",
    summary:"Replace this with the factual result or explain the blocker.",
    files:[],
    evidence:"Add verifiable evidence, or state what could not be verified."
  };
}


/**
 * Parse strict JSON replies, including a single full-message Markdown code fence.
 * Deliberately does not scrape JSON from surrounding prose.
 */
export function parseSpecialistResponseJson(raw) {
  if(typeof raw!=="string"||!raw.trim()) throw new Error("Paste the specialist JSON response first.");
  let source=raw.trim();
  const fenced=source.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  if(fenced) source=fenced[1].trim();
  let parsed;
  try { parsed=JSON.parse(source); }
  catch { throw new Error("Response must be valid JSON, optionally inside one Markdown JSON code block."); }
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)) throw new Error("The specialist response must be a JSON object.");
  return parsed;
}

/**
 * Validate a manually returned specialist result against its exact task.
 * Validation checks shape and routing only; it does not verify the truth of claims.
 */
export function validateSpecialistHandoffResponse({ roomId, taskId, role, response } = {}) {
  const cleanRoomId = clean(roomId, 100);
  const cleanTaskId = clean(taskId, 100);
  const cleanRole = clean(role, 32).toLowerCase();
  if (!cleanRoomId || !cleanTaskId || !ROLES.has(cleanRole)) {
    throw new Error("A valid room ID, task ID and specialist role are required.");
  }
  if (!response || typeof response !== "object" || Array.isArray(response)) {
    throw new Error("The specialist response must be a JSON object.");
  }
  const allowed = new Set(["protocol","roomId","taskId","role","status","summary","files","evidence"]);
  if (Object.keys(response).some(key => !allowed.has(key))) {
    throw new Error("The specialist response contains unsupported fields.");
  }
  if (response.protocol !== "ai-space-specialist-result/v1" ||
      response.roomId !== cleanRoomId || response.taskId !== cleanTaskId ||
      response.role !== cleanRole) {
    throw new Error("The response protocol, room ID, task ID or role does not match this handoff.");
  }
  if (!["completed","blocked"].includes(response.status)) {
    throw new Error("The specialist response status must be completed or blocked.");
  }
  const summary = clean(response.summary, 1000);
  const evidence = clean(response.evidence, 1000);
  if (!summary || typeof response.summary !== "string" || response.summary.length > 1000) {
    throw new Error("A factual summary of at most 1000 characters is required.");
  }
  if (typeof response.evidence !== "string" || response.evidence.length > 1000) {
    throw new Error("Evidence must be a string of at most 1000 characters.");
  }
  const files = response.files === undefined ? [] : response.files;
  if (!Array.isArray(files) || files.length > 20 ||
      files.some(file => typeof file !== "string" || !file.trim() || file.length > 240)) {
    throw new Error("Files must be an array of at most 20 non-empty paths, each at most 240 characters.");
  }
  const room = readTeamRoom(cleanRoomId);
  if (!room || room.status !== "active") throw new Error("The matching active team room was not found.");
  const task = room.tasks.find(item => item.id === cleanTaskId);
  if (!task || task.assignedTo !== cleanRole) throw new Error("The matching task and assigned role were not found.");
  if (!["pending","running","blocked"].includes(task.status)) {
    throw new Error("This task is not in a state that can accept a returned handoff.");
  }
  return {
    protocol: response.protocol,
    roomId: cleanRoomId,
    taskId: cleanTaskId,
    role: cleanRole,
    status: response.status,
    summary,
    files: files.map(file => file.trim()),
    evidence,
    schemaStatus: "valid",
    claimStatus: "unverified",
    boardUpdated: false,
    trustBoundary: "This confirms response shape and task routing only. It does not prove the work, files, commits, tests or evidence are genuine."
  };
}


export function importSpecialistHandoffResponse({ roomId, taskId, role, response } = {}) {
  const checked = validateSpecialistHandoffResponse({roomId,taskId,role,response});
  const room = readTeamRoom(checked.roomId);
  const task = room?.tasks.find(item=>item.id===checked.taskId);
  if (!task || !["pending","running"].includes(task.status)) {
    throw new Error("Only a pending or running task can accept an imported specialist response.");
  }
  const recordedResult = [
    "UNVERIFIED EXTERNAL RESPONSE — human review required before completion.",
    "Claimed status: " + checked.status,
    "Summary: " + checked.summary,
    "Files: " + (checked.files.join(", ") || "none supplied"),
    "Evidence: " + (checked.evidence || "none supplied")
  ].join("\n");
  const updated = updateTeamTask(checked.roomId,checked.taskId,"blocked",recordedResult);
  if (!updated) throw new Error("The task could not be moved to blocked review status.");
  postTeamMessage(checked.roomId,checked.role,"external-response-import",
    "A manual external-AI response was imported for task " + checked.taskId + ". Its structure and routing were checked, but its claims and evidence remain unverified. Human review is required before marking the task completed.");
  return {...checked,boardUpdated:true,taskStatus:"blocked",claimStatus:"unverified",downstreamHandoffAllowed:false,nextRequiredAction:"Independently inspect the supplied work and evidence, then explicitly update the task after review.",trustBoundary:"Importing a response records an unverified claim. It never marks the task complete or unlocks dependent tasks."};
}

export function reviewImportedSpecialistResponse({roomId,taskId,decision,reviewNotes,operatorAcknowledged}={}) {
  const cleanRoomId=clean(roomId,100),cleanTaskId=clean(taskId,100),notes=clean(reviewNotes,1000);
  if(!cleanRoomId||!cleanTaskId) throw new Error("A valid room ID and task ID are required.");
  if(!["approve","reject"].includes(decision)) throw new Error("Review decision must be approve or reject.");
  if(operatorAcknowledged!==true) throw new Error("Explicit operator acknowledgement is required.");
  if(!notes) throw new Error("Record what evidence was inspected and why the response was approved or rejected.");
  const room=readTeamRoom(cleanRoomId);
  if(!room||room.status!=="active") throw new Error("The matching active team room was not found.");
  const task=room.tasks.find(item=>item.id===cleanTaskId);
  if(!task||task.status!=="blocked"||!task.result.startsWith("UNVERIFIED EXTERNAL RESPONSE")) throw new Error("Only a blocked task containing an imported external response can be reviewed here.");
  if(decision==="reject") {
    const message=postTeamMessage(cleanRoomId,"coordinator","operator-review-rejected","Operator rejected imported response for task "+cleanTaskId+". Review notes: "+notes);
    if(!message) throw new Error("The review decision could not be recorded.");
    return {roomId:cleanRoomId,taskId:cleanTaskId,decision:"reject",taskStatus:"blocked",downstreamHandoffAllowed:false,reviewerIdentity:"self-attested-unverified",notesRecorded:true};
  }
  if(task.dependsOn.some(id=>room.tasks.find(item=>item.id===id)?.status!=="completed")) throw new Error("The task still has incomplete dependencies and cannot be approved.");
  const completedResult=("OPERATOR-REVIEWED EXTERNAL RESPONSE. Approval is a local operator attestation, not independent proof of the claims. Review notes: "+notes).slice(0,1000);
  const started=updateTeamTask(cleanRoomId,cleanTaskId,"running");
  if(!started) throw new Error("The blocked task could not enter the review-approved state.");
  const completed=updateTeamTask(cleanRoomId,cleanTaskId,"completed",completedResult);
  if(!completed) { updateTeamTask(cleanRoomId,cleanTaskId,"blocked","Operator approval could not be committed; manual review is still required."); throw new Error("Approval could not be committed. The task was returned to blocked review."); }
  const message=postTeamMessage(cleanRoomId,"coordinator","operator-review-approved","Operator approved imported response for task "+cleanTaskId+". Review notes: "+notes);
  return {roomId:cleanRoomId,taskId:cleanTaskId,decision:"approve",taskStatus:"completed",downstreamHandoffAllowed:true,reviewerIdentity:"self-attested-unverified",notesRecorded:true,reviewMessageRecorded:Boolean(message),trustBoundary:"Approval records a local operator attestation. It does not authenticate the operator or independently prove external claims."};
}
