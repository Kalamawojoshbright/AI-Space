import test from "node:test";
import assert from "node:assert/strict";
import {listEvaluationBenchmarks,startEvaluationSession,submitEvaluationResponse,reviewEvaluationResponse,getEvaluationSession,listEvaluationSessions,revealEvaluationResults,getEvaluationHandoffPacket,summarizeEvaluationTaskFit,checkObjectiveEvaluationResponse,exportEvaluationBackup,importEvaluationBackup} from "../agent-evaluation.js";
class MemoryStorage{constructor(){this.data=new Map();}getItem(k){return this.data.get(k)||null;}setItem(k,v){this.data.set(k,String(v));}}
let old,had;
test.beforeEach(()=>{had=Object.prototype.hasOwnProperty.call(globalThis,"localStorage");old=globalThis.localStorage;Object.defineProperty(globalThis,"localStorage",{value:new MemoryStorage(),writable:true,configurable:true});});
test.afterEach(()=>{if(had)Object.defineProperty(globalThis,"localStorage",{value:old,writable:true,configurable:true});else delete globalThis.localStorage;});

test("benchmark catalogue exposes fixed prompts and transparent rubrics",()=>{
 const result=listEvaluationBenchmarks();
 assert.equal(result.benchmarks.length,3);
 assert.ok(result.benchmarks.every(x=>x.prompt.length>30&&x.criteria.length>=4));
 assert.match(result.scoring,/reviewer scores/);
});

test("evaluation session gives each candidate the same task and blind aliases",()=>{
 const session=startEvaluationSession({task_id:"source-check-v1",candidates:["provider one","provider two"]});
 assert.equal(session.candidates[0].blindLabel,"Candidate A");
 assert.equal(session.candidates[1].blindLabel,"Candidate B");
 assert.ok(session.task.prompt.length>30);
 assert.equal(session.instruction.includes("does not contact"),true);
 assert.equal(getEvaluationSession(session.sessionId).submissions.length,0);
 assert.equal("submittedLabel" in getEvaluationSession(session.sessionId).candidates[0],false);
});

test("handoff packets give candidates the same fixed task and block duplicate or invalid packets",()=>{
 const session=startEvaluationSession({task_id:"source-check-v1",candidates:["Claude","Gemini"]});
 const a=getEvaluationHandoffPacket({session_id:session.sessionId,candidate_id:"candidate-1"});
 const b=getEvaluationHandoffPacket({session_id:session.sessionId,candidate_id:"candidate-2"});
 assert.equal(a.packet,b.packet);
 assert.match(a.packet,/mobile-money fraud risk/);
 assert.equal(a.blindLabel,"Candidate A");
 assert.equal(a.packet.includes("Claude"),false);
 submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:"Completed answer"});
 assert.throws(()=>getEvaluationHandoffPacket({session_id:session.sessionId,candidate_id:"candidate-1"}),/already submitted/);
 assert.throws(()=>getEvaluationHandoffPacket({session_id:session.sessionId,candidate_id:"candidate-9"}),/does not belong/);
});

test("submissions are bounded, one per candidate, and remain unreviewed",()=>{
 const session=startEvaluationSession({task_id:"structured-extraction-v1",candidates:["A","B"]});
 const first=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:'{"project":"AI Space"}',evidence_refs:["https://example.org/data?secret=1"]});
 assert.equal(first.reviewStatus,"unreviewed");
 assert.throws(()=>submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:"duplicate"}),/already submitted/);
 assert.equal(getEvaluationSession(session.sessionId).submissions[0].evidenceRefs[0],"https://example.org/data");
 submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-2",response:'{"project":"AI Space"}'});
 assert.equal(getEvaluationSession(session.sessionId).status,"ready-for-review");
});

test("human rubric review requires every criterion, bounded scores and rationale",()=>{
 const session=startEvaluationSession({task_id:"code-review-v1",candidates:["Agent A","Agent B"]});
 const sub=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:"Review response"});
 assert.throws(()=>reviewEvaluationResponse({session_id:session.sessionId,submission_id:sub.submissionId,scores:{},rationale:"Too short"}),/Collect every candidate response/);
 const criteria=listEvaluationBenchmarks().benchmarks.find(x=>x.id==="code-review-v1").criteria;
 const second=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-2",response:"Second review response"});
 assert.throws(()=>revealEvaluationResults(session.sessionId),/every response has been reviewed/);
 const scores=Object.fromEntries(criteria.map(x=>[x.id,2]));
 assert.throws(()=>reviewEvaluationResponse({session_id:session.sessionId,submission_id:sub.submissionId,scores:{},rationale:"Too short"}),/Score every rubric/);
 assert.throws(()=>reviewEvaluationResponse({session_id:session.sessionId,submission_id:sub.submissionId,scores:{...scores,boundary:3},rationale:"A detailed review rationale."}),/0, 1 or 2/);
 const result=reviewEvaluationResponse({session_id:session.sessionId,submission_id:sub.submissionId,scores:criteria.map(x=>({criterion_id:x.id,score:2})),rationale:"All criteria were met with clear evidence.",evidence_refs:["https://example.org/review?token=x"]});
 assert.equal(result.review.percent,100);
 assert.equal(result.review.reviewer,"visitor-entered-review");
 assert.equal(result.review.evidenceRefs[0],"https://example.org/review");
 assert.match(result.trustBoundary,/not independently authenticated/);
 assert.throws(()=>reviewEvaluationResponse({session_id:session.sessionId,submission_id:sub.submissionId,scores,rationale:"Trying to review twice."}),/already has a review/);
 const partial=Object.fromEntries(criteria.map(x=>[x.id,1]));
 reviewEvaluationResponse({session_id:session.sessionId,submission_id:second.submissionId,scores:partial,rationale:"Partly meets the review criteria."});
 const revealed=revealEvaluationResults(session.sessionId);
 assert.equal(revealed.results[0].submittedLabel,"Agent A");
 assert.equal(revealed.results[0].blindLabel,"Candidate A");
 assert.equal(revealed.results[0].review.percent,100);
 assert.match(revealed.rankingScope,/this benchmark only/);
});

test("objective structured-extraction checks validate JSON keys and exact values without replacing human review",()=>{
 const session=startEvaluationSession({task_id:"structured-extraction-v1",candidates:["One","Two"]});
 const a=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:JSON.stringify({project:"AI Space",goal:"coordinate independent AI agents",stage:"prototype",constraint:"limited mobile data",next_milestone:"agent evaluation"})});
 const b=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-2",response:'{"project":"AI Space","goal":"wrong","stage":"prototype","constraint":"limited mobile data","next_milestone":"agent evaluation","extra":"invented"}'});
 const good=checkObjectiveEvaluationResponse({session_id:session.sessionId,submission_id:a.submissionId});
 assert.equal(good.blindLabel,"Candidate A");
 assert.equal(good.passed,4);
 assert.equal(good.humanReviewRequired,true);
 const bad=checkObjectiveEvaluationResponse({session_id:session.sessionId,submission_id:b.submissionId});
 assert.equal(bad.checks.find(x=>x.criterionId==="values").passed,false);
 assert.equal(bad.checks.find(x=>x.criterionId==="no-invention").passed,false);
 assert.throws(()=>checkObjectiveEvaluationResponse({session_id:session.sessionId,submission_id:"missing"}),/Submission not found/);
 const other=startEvaluationSession({task_id:"source-check-v1",candidates:["One","Two"]});
 const sub=submitEvaluationResponse({session_id:other.sessionId,candidate_id:"candidate-1",response:"Answer"});
 assert.throws(()=>checkObjectiveEvaluationResponse({session_id:other.sessionId,submission_id:sub.submissionId}),/no deterministic objective checker/);
});

test("task-fit summaries aggregate only fully reviewed sessions for the same benchmark and candidate label",()=>{
 const complete=(labels,scores)=>{
  const session=startEvaluationSession({task_id:"structured-extraction-v1",candidates:labels});
  const criteria=listEvaluationBenchmarks().benchmarks.find(x=>x.id==="structured-extraction-v1").criteria;
  for(let i=0;i<labels.length;i++) submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-"+(i+1),response:"Response from "+labels[i]});
  for(let i=0;i<labels.length;i++){const id=getEvaluationSession(session.sessionId).submissions[i].id;reviewEvaluationResponse({session_id:session.sessionId,submission_id:id,scores:criteria.map(x=>({criterion_id:x.id,score:scores[i]})),rationale:"A sufficiently detailed review rationale."});}
  return session;
 };
 complete(["Claude","Gemini"],[2,1]);
 complete(["claude","Other"],[1,0]);
 const incomplete=startEvaluationSession({task_id:"structured-extraction-v1",candidates:["Claude","Another"]});
 submitEvaluationResponse({session_id:incomplete.sessionId,candidate_id:"candidate-1",response:"Not complete"});
 const result=summarizeEvaluationTaskFit({task_id:"structured-extraction-v1"});
 const claude=result.results.find(x=>x.candidateLabel==="Claude");
 assert.equal(claude.sampleSize,2);
 assert.equal(claude.medianReviewedScorePercent,75);
 assert.equal(result.results.some(x=>x.candidateLabel==="Gemini"),true);
 assert.equal(result.results.some(x=>x.candidateLabel==="Another"),false);
 assert.match(result.trustBoundary,/unauthenticated/);
 assert.match(result.recommendationScope,/same benchmark/);
});

test("session list reports progress without claiming a capability score",()=>{
 const session=startEvaluationSession({task_id:"source-check-v1",candidates:["One","Two"]});
 submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:"Answer one"});
 const row=listEvaluationSessions()[0];
 assert.equal(row.submissionCount,1);
 assert.equal(row.reviewedCount,0);
 assert.equal(row.status,"collecting");
});


test("evaluation backups export and restore completed sessions without losing blind reviews",()=>{
 const session=startEvaluationSession({task_id:"structured-extraction-v1",candidates:["Provider A","Provider B"]});
 const criteria=listEvaluationBenchmarks().benchmarks.find(x=>x.id==="structured-extraction-v1").criteria;
 const a=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:"A complete response from candidate A."});
 const b=submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-2",response:"A complete response from candidate B."});
 for(const sub of [a,b]) reviewEvaluationResponse({session_id:session.sessionId,submission_id:sub.submissionId,scores:criteria.map(x=>({criterion_id:x.id,score:2})),rationale:"All required fields and values are correct."});
 const exported=exportEvaluationBackup();
 assert.equal(exported.format,"ai-space-evaluation-backup");
 assert.equal(exported.sessionCount,1);
 assert.match(exported.backup,/Provider A/);
 globalThis.localStorage.setItem("ai-space.agent-evaluation.v1","[]");
 const restored=importEvaluationBackup({backup:exported.backup});
 assert.equal(restored.imported,1);
 assert.equal(restored.skipped,0);
 const restoredSession=getEvaluationSession(session.sessionId);
 assert.equal(restoredSession.status,"reviewed");
 assert.equal(restoredSession.submissions.length,2);
 assert.equal(restoredSession.submissions[0].review.percent,100);
 assert.equal(restoredSession.candidates[0].submittedLabel,undefined);
 const revealed=revealEvaluationResults(session.sessionId);
 assert.equal(revealed.results.length,2);
 assert.equal(revealed.results[0].submittedLabel,"Provider A");
});

test("evaluation backup import merges idempotently, supports replace and rejects malformed input safely",()=>{
 const session=startEvaluationSession({task_id:"source-check-v1",candidates:["One","Two"]});
 const backup=exportEvaluationBackup().backup;
 const duplicate=importEvaluationBackup({backup});
 assert.equal(duplicate.imported,0);
 assert.equal(duplicate.duplicates,1);
 assert.throws(()=>importEvaluationBackup({backup:"not-json"}),/valid JSON/);
 assert.throws(()=>importEvaluationBackup({backup:JSON.stringify({format:"other",version:1,sessions:[]})}),/Unsupported/);
 const invalid={format:"ai-space-evaluation-backup",version:1,sessions:[{id:"bad",taskId:"source-check-v1"}]};
 assert.throws(()=>importEvaluationBackup({backup:JSON.stringify(invalid)}),/No valid evaluation sessions/);
 const replaced=importEvaluationBackup({backup:JSON.stringify({format:"ai-space-evaluation-backup",version:1,sessions:[]}),mode:"replace"});
 assert.equal(replaced.totalSessions,0);
 assert.equal(listEvaluationSessions().length,0);
});

test("evaluation backup import rejects duplicate submission identifiers without changing local data",()=>{
 const session=startEvaluationSession({task_id:"source-check-v1",candidates:["One","Two"]});
 submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-1",response:"First candidate response"});
 submitEvaluationResponse({session_id:session.sessionId,candidate_id:"candidate-2",response:"Second candidate response"});
 const payload=JSON.parse(exportEvaluationBackup().backup);
 payload.sessions[0].submissions[1].id=payload.sessions[0].submissions[0].id;
 assert.throws(()=>importEvaluationBackup({backup:JSON.stringify(payload)}),/No valid evaluation sessions/);
 assert.equal(listEvaluationSessions().length,1);
 assert.equal(listEvaluationSessions()[0].id,session.sessionId);
});

test("replace import is atomic and preserves existing sessions when any backup record is invalid",()=>{
 const existing=startEvaluationSession({task_id:"source-check-v1",candidates:["Local A","Local B"]});
 const validSession=JSON.parse(exportEvaluationBackup().backup).sessions[0];
 const backup={format:"ai-space-evaluation-backup",version:1,sessions:[
  validSession,
  {id:"also-invalid",taskId:"unknown-benchmark",candidates:[],submissions:[],reviews:[]}
 ]};
 assert.throws(()=>importEvaluationBackup({backup:JSON.stringify(backup),mode:"replace"}),/existing evaluations were left unchanged/);
 const sessions=listEvaluationSessions();
 assert.equal(sessions.length,1);
 assert.equal(sessions[0].id,existing.sessionId);
});

test("evaluation backup merge preserves existing sessions at capacity",()=>{
 for(let i=0;i<40;i++) startEvaluationSession({task_id:"source-check-v1",candidates:["Candidate A","Candidate B"]});
 const before=listEvaluationSessions().map(x=>x.id);
 const payload=JSON.parse(exportEvaluationBackup().backup);
 payload.sessions.push({...payload.sessions[0],id:"eval-imported12345678"});
 const result=importEvaluationBackup({backup:JSON.stringify(payload)});
 assert.equal(result.duplicates,40);
 assert.equal(result.capacitySkipped,1);
 assert.equal(result.totalSessions,40);
 assert.deepEqual(new Set(listEvaluationSessions().map(x=>x.id)),new Set(before));
 const tooMany=Array.from({length:41},(_,i)=>({...payload.sessions[0],id:"eval-imported"+String(i).padStart(5,"0")}));
 assert.throws(()=>importEvaluationBackup({backup:JSON.stringify({format:"ai-space-evaluation-backup",version:1,sessions:tooMany}),mode:"replace"}),/at most 40 sessions/);
});
