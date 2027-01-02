function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
}

export function renderOwnerManagementPage({displayName,projects=[],connections=[],tasks=[],csrf}) {
  const hidden = '<input type="hidden" name="csrf" value="'+escapeHtml(csrf)+'">';
  const projectRows = projects.length ? projects.map(project => (
    '<article class="item"><h3>'+escapeHtml(project.title)+'</h3><p>'+escapeHtml(project.summary||"No summary yet.")+'</p>'+
    '<p class="muted">Sharing: <strong>'+escapeHtml(project.visibility)+'</strong></p>'+
    '<form method="post" action="/auth/projects/share">'+hidden+
    '<input type="hidden" name="project_id" value="'+escapeHtml(project.project_id)+'">'+
    '<label>Who can read this project? <select name="visibility">'+
    '<option value="private"'+(project.visibility==="private"?" selected":"")+'>Only me</option>'+
    '<option value="shared_with_connected_agents"'+(project.visibility==="shared_with_connected_agents"?" selected":"")+'>Connected assistants I approve</option>'+
    '</select></label><button>Save sharing</button></form></article>'
  )).join("") : '<p class="muted">No projects yet. Create one below.</p>';
  const connectionRows = connections.length ? connections.map(connection => (
    '<article class="item"><h3>'+escapeHtml(connection.clientName)+'</h3>'+
    '<p class="muted">Approved scopes: '+escapeHtml(connection.scopes.join(", "))+'</p>'+
    '<form method="post" action="/auth/connections/revoke">'+hidden+
    '<input type="hidden" name="client_id" value="'+escapeHtml(connection.clientId)+'">'+
    '<button class="danger">Revoke this assistant</button></form></article>'
  )).join("") : '<p class="muted">No assistants have been approved yet.</p>';
  const taskRows = tasks.length ? tasks.map(task => (
    '<article class="item"><h3>'+escapeHtml(task.title)+'</h3>'+
    '<p class="muted">Status: '+escapeHtml(task.status)+' · '+escapeHtml(task.created_by_client_id||"Owner-created")+'</p>'+
    (task.status==="proposed" ? '<form method="post" action="/auth/tasks/approve">'+hidden+
      '<input type="hidden" name="task_id" value="'+escapeHtml(task.task_id)+'">'+
      '<button>Approve draft (does not execute)</button></form>' : '')+
    '</article>'
  )).join("") : '<p class="muted">No tasks have been proposed.</p>';
  const body = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="referrer" content="no-referrer"><title>Workspace access · AI Space</title>'+
    '<style>body{font:16px system-ui,sans-serif;background:#101522;color:#edf2ff;margin:0;padding:22px}.wrap{max-width:760px;margin:4vh auto}.panel{background:#1b2435;border:1px solid #344158;border-radius:16px;padding:22px;margin:16px 0}h1{font-size:28px}h2{font-size:20px}.muted,p{color:#b9c6d9;line-height:1.5}.item{border-top:1px solid #344158;padding:12px 0}input,textarea,select{display:block;box-sizing:border-box;width:100%;padding:10px;margin:6px 0 12px;background:#101522;color:#edf2ff;border:1px solid #50617a;border-radius:8px}textarea{min-height:90px}button{background:#8bd6ba;color:#10231d;border:0;padding:10px 14px;border-radius:8px;font-weight:700;margin-top:8px}.danger{background:#f0b3a9;color:#32140f}a{color:#8bd6ba}</style>'+
    '<main class="wrap"><p class="muted">AI SPACE · OWNER CONTROLS</p><h1>Your workspace connections</h1><p>Signed in as <strong>'+escapeHtml(displayName)+'</strong>. Private projects stay private unless you explicitly share them.</p>'+
    '<section class="panel"><h2>Projects and sharing</h2>'+projectRows+
    '<h3>Create a project</h3><form method="post" action="/auth/projects/create">'+hidden+
    '<label>Project name<input name="title" maxlength="200" required></label>'+
    '<label>Summary<textarea name="summary" maxlength="12000"></textarea></label>'+
    '<button>Create private project</button></form></section>'+
    '<section class="panel"><h2>Connected assistants</h2>'+connectionRows+'</section>'+
    '<section class="panel"><h2>Proposed tasks</h2><p class="muted">Approving a draft records your approval; it does not run code or contact external services.</p>'+taskRows+'</section>'+
    '<form method="post" action="/auth/logout">'+hidden+'<button class="danger">Sign out</button></form><p class="muted">This page never displays API keys or provider credentials.</p></main></html>';
  return new Response(body,{status:200,headers:{
    "content-type":"text/html; charset=utf-8",
    "cache-control":"no-store",
    "referrer-policy":"no-referrer",
    "x-content-type-options":"nosniff",
    "content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  }});
}
