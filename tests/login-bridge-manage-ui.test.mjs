import test from "node:test";
import assert from "node:assert/strict";
import {renderOwnerManagementPage} from "../gateway/manage-ui.js";
import {readFileSync} from "node:fs";

const worker=readFileSync(new URL("../gateway/worker.js",import.meta.url),"utf8");

test("owner management page escapes untrusted project, client and task content",async()=>{
  const page=renderOwnerManagementPage({
    displayName:"<img src=x onerror=alert(1)>",
    csrf:"safe-csrf",
    projects:[{project_id:"p1",title:"<script>alert(1)</script>",summary:"<b>private</b>",visibility:"private"}],
    connections:[{clientId:"c1",clientName:"<svg onload=alert(1)>",scopes:["workspace:read"]}],
    tasks:[{task_id:"t1",title:"<script>task</script>",status:"proposed",created_by_client_id:"c1"}]
  });
  const html=await page.text();
  assert.doesNotMatch(html,/<script>|<img|<svg|<b>/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/name="csrf" value="safe-csrf"/);
});

test("new projects are private by default and scoped to the signed-in owner",()=>{
  assert.match(worker,/INSERT INTO workspace_projects \(project_id,owner_id,title,summary,visibility,created_at,updated_at\) VALUES \(\?,\?,\?,\?,'private',\?,\?\)/);
  assert.match(worker,/bind\(projectId,session\.ownerId,title,summary,now,now\)/);
});

test("project sharing changes are owner-scoped and restricted to two visibility values",()=>{
  assert.match(worker,/\["private","shared_with_connected_agents"\]\.includes\(visibility\)/);
  assert.match(worker,/WHERE project_id=\? AND owner_id=\?/);
  assert.match(worker,/project_sharing_changed/);
});

test("task approval is owner-scoped and only changes proposed tasks without execution",()=>{
  assert.match(worker,/SET status='approved',updated_at=\? WHERE task_id=\? AND owner_id=\? AND status='proposed'/);
  assert.match(worker,/task_proposal_approved/);
  assert.doesNotMatch(worker,/runApprovedTask\(|executeApprovedTask\(/);
});

test("owner management forms use a browser-bound CSRF token",()=>{
  assert.match(worker,/aispace_manage_csrf/);
  assert.match(worker,/form\.get\("csrf"\)!==cookieValue\(request,"aispace_manage_csrf"\)/);
  assert.match(worker,/renderOwnerManagementPage/);
});
