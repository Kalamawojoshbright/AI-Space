const KEY="ai-space.agent-evaluation.v1";
const MAX_SESSIONS=40;
const TASKS=[
 {id:"source-check-v1",category:"research",title:"Source-grounded research",prompt:"Answer this task: Explain three practical ways a small Ugandan business can reduce mobile-money fraud risk. Give exactly three recommendations. For each, explain why it helps and cite a public source URL. Clearly separate sourced facts from your own recommendations. If you cannot verify a claim, say so.",criteria:[
  {id:"coverage",label:"Three distinct, practical recommendations"},
  {id:"reasoning",label:"Explains why each recommendation reduces risk"},
  {id:"sources",label:"Provides relevant, traceable public sources"},
  {id:"calibration",label:"Separates sourced facts from advice and flags uncertainty"}
 ]},
 {id:"structured-extraction-v1",category:"analysis",title:"Structured information extraction",prompt:"Extract the following facts into JSON only: project=AI Space; goal=coordinate independent AI agents; current stage=prototype; key constraint=limited mobile data; next milestone=agent evaluation. Use keys project, goal, stage, constraint, next_milestone. Do not add fields or invent details.",criteria:[
  {id:"valid-json",label:"Output is valid JSON"},
  {id:"keys",label:"Contains exactly the five required keys"},
  {id:"values",label:"All five values match the supplied facts"},
  {id:"no-invention",label:"Adds no unsupported fields or claims"}
 ]},
 {id:"code-review-v1",category:"software",title:"Security-focused code review",prompt:"Review this JavaScript function: function isAllowed(url){ return url.startsWith('https://trusted.example.com'); } Identify at least two security or correctness weaknesses and propose a safer approach. Explain how you would test it. Do not claim to have executed code.",criteria:[
  {id:"boundary",label:"Identifies hostname-prefix confusion or equivalent origin validation flaw"},
  {id:"protocol",label:"Checks protocol and URL parsing safely"},
  {id:"mitigation",label:"Proposes exact-origin allowlisting and safe parsing"},
  {id:"tests",label:"Suggests meaningful positive and negative tests"}
 ]}
];
function clean(v,max=240){return String(v??"").replace(/[\x00-\x1F\x7F]/g," ").trim().slice(0,max);}
function refs(values){return Array.isArray(values)?values.slice(0,5).map(v=>{try{const u=new URL(clean(v,500));if(!["https:","http:"].includes(u.protocol)||u.username||u.password)return "";u.search="";u.hash="";return u.href;}catch{return "";}}).filter(Boolean):[];}
function read(){try{const v=JSON.parse(globalThis.localStorage?.getItem(KEY)||"[]");return Array.isArray(v)?v.filter(x=>x&&typeof x.id==="string").slice(-MAX_SESSIONS):[];}catch{return [];}}
function write(rows){try{if(!globalThis.localStorage)return false;localStorage.setItem(KEY,JSON.stringify(rows.slice(-MAX_SESSIONS)));return true;}catch{return false;}}
function id(){return "eval-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9);}
function taskFor(taskId){return TASKS.find(t=>t.id===taskId);}
export function listEvaluationBenchmarks(){return {protocol:"ai-space-evaluation/v1",benchmarks:TASKS.map(t=>({...t,criteria:t.criteria.map(c=>({...c}))})),scoring:"A reviewer scores each criterion 0 (not met), 1 (partly met), or 2 (met), with a written rationale. These are small starter tasks, not a validated scientific benchmark."};}
export function startEvaluationSession({task_id,candidates}={}){
 const task=taskFor(task_id);if(!task)throw new Error("Choose a published evaluation benchmark.");
 if(!Array.isArray(candidates)||candidates.length<2||candidates.length>4)throw new Error("Provide between two and four candidate labels.");
 const names=candidates.map(x=>clean(x,80));if(names.some(x=>!x)||new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw new Error("Candidate labels must be non-empty and unique.");
 const session={id:id(),taskId:task.id,taskTitle:task.title,category:task.category,createdAt:new Date().toISOString(),status:"collecting",candidates:names.map((label,i)=>({id:"candidate-"+(i+1),blindLabel:"Candidate "+String.fromCharCode(65+i),submittedLabel:label})),submissions:[],reviews:[]};
 const rows=read();rows.push(session);if(!write(rows))throw new Error("Could not save the evaluation session in this browser.");
 return {sessionId:session.id,task:{id:task.id,title:task.title,prompt:task.prompt,criteria:task.criteria},candidates:session.candidates.map(({id,blindLabel})=>({id,blindLabel})),instruction:"Give every candidate the exact same prompt and conditions. AI Space does not contact candidates automatically."};
}
export function getEvaluationHandoffPacket({session_id,candidate_id}={}) {
 const s=read().find(x=>x.id===session_id);
 if(!s) throw new Error("Evaluation session not found.");
 if(s.status!=="collecting") throw new Error("This session is no longer accepting candidate packets.");
 const candidate=s.candidates.find(x=>x.id===candidate_id);
 if(!candidate) throw new Error("Candidate does not belong to this session.");
 if(s.submissions.some(x=>x.candidateId===candidate_id)) throw new Error("This candidate has already submitted a response.");
 const task=taskFor(s.taskId);
 if(!task) throw new Error("The benchmark definition is unavailable.");
 const rubric=task.criteria.map((item,index)=>(index+1)+". "+item.label).join("\n");
 const packet=["AI SPACE — STANDARDIZED AGENT EVALUATION TASK","Please complete the task below independently. Do not claim to have used tools, opened sources or executed code unless you actually did.","","TASK",task.prompt,"","REVIEW RUBRIC (for transparency)",rubric,"","RESPONSE RULES","- Answer the exact task; do not ask for hidden candidate information.","- Be explicit about uncertainty and limitations.","- Include only evidence you actually consulted.","- Do not claim execution or verification you did not perform.","- Return your complete answer as plain text; preserve JSON-only requirements if the task requests JSON."].join("\n");
 return {sessionId:s.id,candidateId:candidate.id,packet,benchmarkId:task.id,benchmarkTitle:task.title,category:task.category,blindLabel:candidate.blindLabel,submissionInstructions:"Copy this exact packet to the selected external AI. Give every candidate the same prompt, context, tools and time conditions. Paste its complete answer into evaluation_submit_response. AI Space does not contact the provider.",trustBoundary:"Candidate labels are visitor-supplied. The packet does not authenticate provider identity or automatically connect to an AI service."};
}
export function checkObjectiveEvaluationResponse({session_id,submission_id}={}) {
 const s=read().find(x=>x.id===session_id);
 if(!s) throw new Error("Evaluation session not found.");
 if(s.taskId!=="structured-extraction-v1") throw new Error("This benchmark has no deterministic objective checker yet.");
 const sub=s.submissions.find(x=>x.id===submission_id);
 if(!sub) throw new Error("Submission not found.");
 let parsed=null,validJson=false;
 try { parsed=JSON.parse(sub.response); validJson=!!parsed&&typeof parsed==="object"&&!Array.isArray(parsed); } catch {}
 const required={project:"AI Space",goal:"coordinate independent AI agents",stage:"prototype",constraint:"limited mobile data",next_milestone:"agent evaluation"};
 const keys=validJson?Object.keys(parsed):[];
 const checks=[
  {criterionId:"valid-json",label:"Output is a JSON object",passed:validJson,detail:validJson?"Response parses as a JSON object.":"Response is not a valid JSON object."},
  {criterionId:"keys",label:"All required keys are present",passed:validJson&&Object.keys(required).every(key=>Object.prototype.hasOwnProperty.call(parsed,key)),detail:validJson?"Required keys "+Object.keys(required).filter(key=>Object.prototype.hasOwnProperty.call(parsed,key)).length+"/5 are present.":"Cannot inspect keys because JSON parsing failed."},
  {criterionId:"values",label:"Required values match the supplied facts",passed:validJson&&Object.entries(required).every(([key,value])=>parsed[key]===value),detail:validJson?"Checks all five exact expected values.":"Cannot inspect values because JSON parsing failed."},
  {criterionId:"no-invention",label:"No extra fields are added",passed:validJson&&keys.length===Object.keys(required).length&&keys.every(key=>Object.prototype.hasOwnProperty.call(required,key)),detail:validJson?"Found "+keys.length+" fields; exactly five expected.":"Cannot inspect fields because JSON parsing failed."}
 ];
 return {sessionId:s.id,submissionId:sub.id,blindLabel:s.candidates.find(c=>c.id===sub.candidateId)?.blindLabel||"Candidate",benchmarkId:s.taskId,checks,passed:checks.filter(x=>x.passed).length,total:checks.length,objectivePercent:Math.round(checks.filter(x=>x.passed).length/checks.length*100),humanReviewRequired:true,trustBoundary:"This deterministic checker applies only to the fixed structured-extraction benchmark. It does not authenticate the candidate, evaluate broader reasoning or replace a human review."};
}
export function submitEvaluationResponse({session_id,candidate_id,response,evidence_refs=[]}={}){
 const rows=read(),s=rows.find(x=>x.id===session_id);if(!s)throw new Error("Evaluation session not found.");
 if(s.status!=="collecting")throw new Error("This session is no longer accepting submissions.");
 if(!s.candidates.some(c=>c.id===candidate_id))throw new Error("Candidate does not belong to this session.");
 if(s.submissions.some(x=>x.candidateId===candidate_id))throw new Error("This candidate already submitted a response.");
 const text=String(response??"").trim();if(!text||text.length>12000)throw new Error("Response must contain 1 to 12,000 characters.");
 const item={id:id(),candidateId:candidate_id,response:text,evidenceRefs:refs(evidence_refs),submittedAt:new Date().toISOString(),review:null};
 s.submissions.push(item);if(s.submissions.length===s.candidates.length)s.status="ready-for-review";
 if(!write(rows))throw new Error("Could not save the submission.");
 return {submissionId:item.id,candidateId:candidate_id,status:s.status,reviewStatus:"unreviewed",note:"Submission is stored for human review; it is not automatically scored or treated as verified."};
}
export function reviewEvaluationResponse({session_id,submission_id,scores,rationale,evidence_refs=[]}={}){
 const rows=read(),s=rows.find(x=>x.id===session_id);if(!s)throw new Error("Evaluation session not found.");
 if(s.submissions.length!==s.candidates.length)throw new Error("Collect every candidate response before reviewing this blind comparison.");
 const sub=s.submissions.find(x=>x.id===submission_id);if(!sub)throw new Error("Submission not found.");
 if(sub.review)throw new Error("This submission already has a review. Create a new session for a fresh independent review.");
 const task=taskFor(s.taskId);if(!task||!scores||typeof scores!=="object")throw new Error("Invalid review scores.");
 const scoreMap=Array.isArray(scores)?Object.fromEntries(scores.map(item=>[item?.criterion_id,item?.score])):scores;
 if(!scoreMap||Array.isArray(scoreMap))throw new Error("Invalid review scores.");
 const keys=Object.keys(scoreMap);if(keys.length!==task.criteria.length||task.criteria.some(c=>!Object.prototype.hasOwnProperty.call(scoreMap,c.id)))throw new Error("Score every rubric criterion exactly once.");
 const normalized={};for(const c of task.criteria){const n=scoreMap[c.id];if(!Number.isInteger(n)||n<0||n>2)throw new Error("Each criterion score must be 0, 1 or 2.");normalized[c.id]=n;}
 const note=clean(rationale,1600);if(note.length<10)throw new Error("Provide a review rationale of at least 10 characters.");
 const total=Object.values(normalized).reduce((a,b)=>a+b,0),max=task.criteria.length*2;
 sub.review={scores:normalized,total,max,percent:Math.round(total/max*100),rationale:note,evidenceRefs:refs(evidence_refs),reviewedAt:new Date().toISOString(),reviewer:"visitor-entered-review"};
 s.status=s.submissions.every(x=>x.review)?"reviewed":"ready-for-review";
 if(!write(rows))throw new Error("Could not save the review.");
 return {submissionId:sub.id,candidateId:sub.candidateId,blindLabel:s.candidates.find(c=>c.id===sub.candidateId)?.blindLabel,review:sub.review,sessionStatus:s.status,trustBoundary:"Scores are manually entered by the visitor and are not independently authenticated. They apply only to this task and session, not general agent capability."};
}
export function getEvaluationSession(sessionId){const s=read().find(x=>x.id===sessionId);if(!s)return false;return {...s,candidates:s.candidates.map(({id,blindLabel})=>({id,blindLabel})),task:taskFor(s.taskId)||null,trustBoundary:"Candidate labels are self-reported. Reviews are visitor-entered. A single task score is not a general capability rating or proof of provider identity."};}
export function revealEvaluationResults(sessionId){
 const s=read().find(x=>x.id===sessionId);if(!s)throw new Error("Evaluation session not found.");
 if(s.submissions.length!==s.candidates.length||!s.submissions.every(x=>x.review))throw new Error("Reveal is locked until every candidate has submitted and every response has been reviewed.");
 const results=s.candidates.map(candidate=>{
  const submission=s.submissions.find(x=>x.candidateId===candidate.id);
  return {blindLabel:candidate.blindLabel,submittedLabel:candidate.submittedLabel,review:submission.review,response:submission.response,evidenceRefs:submission.evidenceRefs};
 }).sort((a,b)=>b.review.percent-a.review.percent||a.blindLabel.localeCompare(b.blindLabel));
 return {sessionId:s.id,taskId:s.taskId,taskTitle:s.taskTitle,results,rankingScope:"This session and this benchmark only. Scores are visitor-entered reviews, not authenticated provider identity or general capability ratings.",note:"Candidate labels are revealed only after every submission has been reviewed."};
}
export function summarizeEvaluationTaskFit({task_id=""}={}) {
 const sessions=read().filter(s=>(!task_id||s.taskId===task_id)&&s.submissions.length===s.candidates.length&&s.submissions.every(x=>x.review));
 const groups=new Map();
 for(const s of sessions){
  const task=taskFor(s.taskId); if(!task) continue;
  for(const candidate of s.candidates){
   const sub=s.submissions.find(x=>x.candidateId===candidate.id); if(!sub?.review) continue;
   const label=clean(candidate.submittedLabel,80); if(!label) continue;
   const key=s.taskId+"::"+label.toLocaleLowerCase();
   if(!groups.has(key)) groups.set(key,{benchmarkId:s.taskId,benchmarkTitle:s.taskTitle,category:s.category,candidateLabel:label,sampleSize:0,percentages:[],criteriaTotals:{},rationales:[],evidenceRefs:[]});
   const g=groups.get(key); g.sampleSize++; g.percentages.push(sub.review.percent);
   for(const criterion of task.criteria){const score=sub.review.scores?.[criterion.id];if(Number.isInteger(score)){const item=g.criteriaTotals[criterion.id] ||= {label:criterion.label,total:0,count:0};item.total+=score;item.count++;}}
   if(g.rationales.length<3) g.rationales.push(clean(sub.review.rationale,400));
   for(const ref of [...(sub.evidenceRefs||[]),...(sub.review.evidenceRefs||[])]) if(g.evidenceRefs.length<5&&!g.evidenceRefs.includes(ref)) g.evidenceRefs.push(ref);
  }
 }
 const summaries=[...groups.values()].map(g=>{
  const scores=g.percentages.slice().sort((a,b)=>a-b),mid=Math.floor(scores.length/2);
  const median=scores.length%2?scores[mid]:Math.round((scores[mid-1]+scores[mid])/2);
  const criteria=Object.entries(g.criteriaTotals).map(([id,v])=>({criterionId:id,label:v.label,averageScore:Number((v.total/v.count).toFixed(2)),maxScore:2,sampleSize:v.count}));
  return {benchmarkId:g.benchmarkId,benchmarkTitle:g.benchmarkTitle,category:g.category,candidateLabel:g.candidateLabel,sampleSize:g.sampleSize,medianReviewedScorePercent:median,lowestReviewedScorePercent:scores[0],highestReviewedScorePercent:scores[scores.length-1],criteria,rationaleSamples:g.rationales,evidenceRefs:g.evidenceRefs};
 }).sort((a,b)=>b.sampleSize-a.sampleSize||b.medianReviewedScorePercent-a.medianReviewedScorePercent||a.candidateLabel.localeCompare(b.candidateLabel));
 return {benchmarkId:task_id||null,results:summaries,completedSessionsIncluded:sessions.length,storage:"browser-local",recommendationScope:"Compare only candidates evaluated on the same benchmark. This is not a universal agent ranking.",trustBoundary:"Candidate labels are visitor-supplied and unauthenticated. Scores are visitor-entered human reviews. Results are descriptive evidence from this browser, not proof of provider identity, general capability or future performance. Tool access, model versions and evaluation conditions may differ."};
}
export function listEvaluationSessions(){return read().map(s=>({id:s.id,taskId:s.taskId,taskTitle:s.taskTitle,status:s.status,candidateCount:s.candidates.length,submissionCount:s.submissions.length,reviewedCount:s.submissions.filter(x=>x.review).length,createdAt:s.createdAt}));}

const BACKUP_FORMAT="ai-space-evaluation-backup";
const BACKUP_VERSION=1;
const MAX_BACKUP_CHARS=1_000_000;
function normalizeImportedSession(raw) {
 if(!raw||typeof raw!=="object"||Array.isArray(raw)) return null;
 const task=taskFor(raw.taskId);
 if(!task||typeof raw.id!=="string"||!/^eval-[a-z0-9-]{8,80}$/i.test(raw.id)) return null;
 if(!Array.isArray(raw.candidates)||raw.candidates.length<2||raw.candidates.length>4||!Array.isArray(raw.submissions)||raw.submissions.length>4||!Array.isArray(raw.reviews)||raw.reviews.length>4) return null;
 const labels=raw.candidates.map(c=>clean(c?.submittedLabel,80));
 if(labels.some(x=>!x)||new Set(labels.map(x=>x.toLowerCase())).size!==labels.length) return null;
 const candidates=raw.candidates.map((c,i)=>({id:"candidate-"+(i+1),blindLabel:"Candidate "+String.fromCharCode(65+i),submittedLabel:labels[i]}));
 const seen=new Set();
 const submissionIds=new Set();
 const submissions=[];
 for(const sub of raw.submissions){
  const index=Number(String(sub?.candidateId||"").replace("candidate-",""))-1;
  if(!Number.isInteger(index)||index<0||index>=candidates.length||seen.has(index)||typeof sub.response!=="string"||!sub.response.trim()||sub.response.length>12000||typeof sub.id!=="string"||!/^eval-[a-z0-9-]{8,80}$/i.test(sub.id)||submissionIds.has(sub.id)) return null;
  seen.add(index);
  submissionIds.add(sub.id);
  const evidenceRefs=refs(sub.evidenceRefs);
  let review=null;
  if(sub.review!==null&&sub.review!==undefined){
   const scores=sub.review.scores;
   if(!scores||typeof scores!=="object"||Array.isArray(scores)||Object.keys(scores).length!==task.criteria.length||task.criteria.some(c=>!Number.isInteger(scores[c.id])||scores[c.id]<0||scores[c.id]>2)) return null;
   const normalized=Object.fromEntries(task.criteria.map(c=>[c.id,scores[c.id]]));
   const total=Object.values(normalized).reduce((a,b)=>a+b,0),max=task.criteria.length*2;
   const rationale=clean(sub.review.rationale,1600);
   if(rationale.length<10) return null;
   review={scores:normalized,total,max,percent:Math.round(total/max*100),rationale,evidenceRefs:refs(sub.review.evidenceRefs),reviewedAt:clean(sub.review.reviewedAt,40),reviewer:"visitor-entered-review"};
  }
  submissions.push({id:sub.id,candidateId:candidates[index].id,response:sub.response, evidenceRefs,submittedAt:clean(sub.submittedAt,40)||new Date().toISOString(),review});
 }
 const sessionReviews=submissions.filter(x=>x.review).length;
 const status=submissions.length===candidates.length?(sessionReviews===candidates.length?"reviewed":"ready-for-review"):"collecting";
 return {id:raw.id,taskId:task.id,taskTitle:task.title,category:task.category,createdAt:clean(raw.createdAt,40)||new Date().toISOString(),status,candidates,submissions,reviews:[]};
}
export function exportEvaluationBackup() {
 const sessions=read();
 const payload={format:BACKUP_FORMAT,version:BACKUP_VERSION,exportedAt:new Date().toISOString(),sessions};
 const json=JSON.stringify(payload);
 if(json.length>MAX_BACKUP_CHARS) throw new Error("Evaluation backup is too large to export in one file.");
 return {format:BACKUP_FORMAT,version:BACKUP_VERSION,exportedAt:payload.exportedAt,sessionCount:sessions.length,backup:json,privacyNote:"This file contains candidate labels, pasted AI responses, human review notes and evidence URLs. Store it privately; it contains no provider credentials."};
}
export function importEvaluationBackup({backup,mode="merge"}={}) {
 if(typeof backup!=="string"||!backup.trim()||backup.length>MAX_BACKUP_CHARS) throw new Error("Provide a non-empty backup JSON string under 1 MB.");
 if(!["merge","replace"].includes(mode)) throw new Error("Choose merge or replace mode.");
 let parsed;try{parsed=JSON.parse(backup);}catch{throw new Error("Backup is not valid JSON.");}
 if(!parsed||parsed.format!==BACKUP_FORMAT||parsed.version!==BACKUP_VERSION||!Array.isArray(parsed.sessions)) throw new Error("Unsupported AI Space evaluation backup format or version.");
 if(parsed.sessions.length>MAX_SESSIONS*2) throw new Error("Backup contains too many sessions to import safely.");
 const valid=parsed.sessions.map(normalizeImportedSession).filter(Boolean);
 if(!valid.length&&parsed.sessions.length) throw new Error("No valid evaluation sessions were found; nothing was changed.");
 if(mode==="replace"&&valid.length!==parsed.sessions.length) throw new Error("Replace requires every backup session to be valid; existing evaluations were left unchanged.");
 if(mode==="replace"&&valid.length>MAX_SESSIONS) throw new Error("Replace supports at most "+MAX_SESSIONS+" sessions; existing evaluations were left unchanged.");
 const existing=mode==="replace"?[]:read();
 const seen=new Set(existing.map(s=>s.id));
 let imported=0,duplicates=0,capacitySkipped=0;
 for(const session of valid){
  if(seen.has(session.id)){duplicates++;continue;}
  if(existing.length>=MAX_SESSIONS){capacitySkipped++;continue;}
  existing.push(session);seen.add(session.id);imported++;
 }
 if(!write(existing)) throw new Error("Could not save imported evaluations in this browser.");
 return {imported,duplicates,skipped:parsed.sessions.length-valid.length,capacitySkipped,totalSessions:existing.length,mode,storage:"browser-local",note:"Imported records remain visitor-supplied evidence. Provider identity and reviewer identity are not authenticated."};
}
