import test from "node:test";
import assert from "node:assert/strict";
import {normalizeCapabilityEvidence,recordCapabilityEvidence,listCapabilityEvidence,summarizeCapabilityEvidence} from "../capability-evidence.js";

function memoryStorage(){const data=new Map();return {getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};}

test("capability ledger records bounded metadata and excludes raw output or secrets",()=>{
 const storage=memoryStorage();
 const result=recordCapabilityEvidence({role:"researcher",toolName:"public_search",status:"returned",durationMs:25,
  evidenceRefs:["https://example.org/report?token=private"],rawOutput:"private response",prompt:"secret prompt"},storage);
 assert.equal(result.saved,true);
 const item=listCapabilityEvidence({},storage).entries[0];
 assert.equal(item.role,"researcher");
 assert.equal(item.status,"returned");
 assert.equal(item.evidenceRefs[0],"https://example.org/report");
 assert.equal("rawOutput" in item,false);
 assert.equal("prompt" in item,false);
});

test("invalid roles, tools and outcomes are rejected",()=>{
 assert.equal(normalizeCapabilityEvidence({role:"unknown",toolName:"x",status:"returned"}),null);
 assert.equal(normalizeCapabilityEvidence({role:"builder",toolName:"",status:"returned"}),null);
 assert.equal(normalizeCapabilityEvidence({role:"builder",toolName:"x",status:"success"}),null);
});

test("submitted references and caller-supplied flags cannot promote verification status",()=>{
 const row=normalizeCapabilityEvidence({role:"reviewer",toolName:"audit",status:"returned",verificationStatus:"independently-verified"});
 assert.equal(row.verificationStatus,"unverified");
 const withRef=normalizeCapabilityEvidence({role:"reviewer",toolName:"audit",status:"returned",verificationStatus:"independently-verified",evidenceRefs:["https://example.org/ci"]});
 assert.equal(withRef.verificationStatus,"unverified");
 assert.equal(withRef.evidenceRefs[0],"https://example.org/ci");
});

test("summary groups outcomes and reports median duration without inventing a score",()=>{
 const storage=memoryStorage();
 recordCapabilityEvidence({role:"builder",toolName:"repo_write",status:"returned",durationMs:20},storage);
 recordCapabilityEvidence({role:"builder",toolName:"repo_write",status:"failed",durationMs:40},storage);
 const summary=summarizeCapabilityEvidence(storage);
 assert.equal(summary.totalAttempts,2);
 assert.equal(summary.groups[0].sampleSize,2);
 assert.equal(summary.groups[0].returned,1);
 assert.equal(summary.groups[0].failed,1);
 assert.equal(summary.groups[0].medianDurationMs,30);
 assert.equal(summary.groups[0].performanceScore,null);
});

test("ledger retains a bounded number of records and filters by role",()=>{
 const storage=memoryStorage();
 for(let i=0;i<305;i++) recordCapabilityEvidence({role:i%2?"builder":"tester",toolName:"tool_"+i,status:"blocked"},storage);
 const all=listCapabilityEvidence({limit:300},storage);
 assert.equal(all.total,300);
 assert.equal(all.entries.length,300);
 assert.equal(listCapabilityEvidence({role:"builder"},storage).total,150);
});
