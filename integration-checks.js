import { recordIntegrationEvidence } from "./integration-ledger.js";

function safeDetail(value) {
  return String(value || "").replace(/gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}/g,"[redacted]").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,180);
}

export async function runSafeIntegrationChecks({githubCheck,mcpCheck,record=recordIntegrationEvidence,now=()=>Date.now()}={}) {
  const definitions=[
    {name:"GitHub",toolName:"check_github_connection",origin:"https://api.github.com",check:githubCheck},
    {name:"MCP server",toolName:"check_mcp_connection",origin:"",check:mcpCheck}
  ];
  const results=[];
  for(const definition of definitions) {
    const started=now();
    let status="blocked";
    let detail="Not connected in this browser tab. Connect it in Connections & permissions.";
    let origin=definition.origin;
    try {
      if(typeof definition.check!=="function") detail="Connection checker is unavailable in this build.";
      else {
        const result=await definition.check();
        if(result?.connected) {
          status="success";
          if(definition.name==="GitHub") detail="Authenticated as @"+safeDetail(result.login||"GitHub user")+".";
          else {origin=safeDetail(result.origin||"");detail="MCP handshake succeeded; "+Number(result.toolCount||0)+" tool(s) published."; }
        }
      }
    } catch(error) {status="error";detail=safeDetail(error?.message||"Connection check failed.")||"Connection check failed.";}
    const durationMs=Math.max(0,Math.min(600000,now()-started));
    try {record({toolName:definition.toolName,category:"integration",status,peerOrigin:origin,durationMs});} catch {}
    results.push({name:definition.name,status,detail,origin,durationMs});
  }
  return {checkedAt:new Date(now()).toISOString(),checks:results,policy:"Only already-connected GitHub and MCP settings are tested. Checks are read-only, bounded to eight seconds per request, and never call an MCP tool or write to GitHub."};
}
