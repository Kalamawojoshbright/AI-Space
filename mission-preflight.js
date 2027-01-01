// Deterministic preflight for proposed mission steps. This classifies; it never executes tools.
const LOCAL_READ = new Set([
  "list_missions","list_mission_runs","get_local_learning_summary","list_signed_mission_receipts",
  "list_agent_identity_proofs","list_integration_evidence","get_integration_summary",
  "discover_open_tools","recommend_open_tools","list_compatibility_profiles","assess_tool_compatibility",
  "recommend_agents_for_task","get_agent_directory","get_agent_customs_link",
  "team_list_rooms","team_read_room","mcp_connection_status","mcp_list_tools","github_connection_status",
  "github_list_repositories","github_list_files","github_get_file","github_list_workflow_runs",
  "github_mission_channel_status","github_list_pr_mission_comments","github_read_pr_mission_log",
  "browser_connection_status","browser_list_tabs","browser_read_page"
]);
const LOCAL_WRITE = new Set([
  "create_mission","add_mission_step","update_mission_step","update_mission_status",
  "create_mission_run","update_mission_run_step","update_mission_run_status",
  "team_create_room","team_post_message","team_assign_task","team_update_task","team_submit_artifact","team_close_room",
  "issue_agent_identity_challenge","verify_agent_identity_proof","create_mission_receipt_draft",
  "verify_signed_mission_receipt"
]);
const IRREVERSIBLE = new Set([
  "github_commit_files","github_write_file","github_create_pull_request","github_post_pr_mission_comment","inspect_agent_site"
]);
const EXTERNAL_READ = new Set([
  "browser_search_web","browser_open_page","browser_navigate_same_site","browser_click_link",
  "github_list_repositories","github_list_files","github_get_file","github_list_workflow_runs",
  "github_mission_channel_status","github_list_pr_mission_comments","github_read_pr_mission_log"
]);
function classifyTool(toolName) {
  if (IRREVERSIBLE.has(toolName)) return "irreversible";
  if (EXTERNAL_READ.has(toolName)) return "external-read";
  if (LOCAL_READ.has(toolName)) return "local-read";
  if (LOCAL_WRITE.has(toolName)) return "local-write";
  if (toolName === "github_create_branch" || toolName === "github_wait_for_pr_mission_reply") return "external-write";
  if (toolName.startsWith("github_")) return "external-write";
  if (toolName.startsWith("browser_")) return "external-write";
  if (toolName.startsWith("mcp_")) return "external-write";
  return "unknown";
}
export function assessMissionExecutionPlan({steps} = {}) {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 20) {
    throw new Error("A mission plan must contain between 1 and 20 steps.");
  }
  const assessed = steps.map((step,index) => {
    if (!step || typeof step !== "object" || Array.isArray(step)) throw new Error("Each plan step must be an object.");
    const title = typeof step.title === "string" ? step.title.trim().slice(0,160) : "";
    const toolName = typeof step.toolName === "string" ? step.toolName.trim().slice(0,120) : "";
    if (!title || !toolName) throw new Error("Every plan step needs a title and proposed tool name.");
    const risk = classifyTool(toolName);
    const approval = risk === "local-read" ? "not-required" :
      risk === "unknown" ? "blocked-unrecognized-tool" : "human-approval-required";
    return {index:index+1,title,toolName,risk,approval,mayExecute:risk !== "unknown"};
  });
  const blocked = assessed.some(step => !step.mayExecute);
  const approvalCount = assessed.filter(step => step.approval === "human-approval-required").length;
  return {
    protocol:"ai-space-mission-preflight/v1",
    status:blocked ? "blocked-unknown-tools" : approvalCount ? "approval-required" : "preflight-clear",
    executionStarted:false,
    steps:assessed,
    summary:{
      total:assessed.length,
      localRead:assessed.filter(step=>step.risk==="local-read").length,
      approvalsRequired:approvalCount,
      blocked:assessed.filter(step=>!step.mayExecute).length
    },
    policy:"Preflight is a planning aid, not an authorization token. The runtime must still enforce its own confirmation and permission checks before every write, external call or irreversible action."
  };
}
