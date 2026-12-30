import test from "node:test";
import assert from "node:assert/strict";
import {normalizeIntegrationEvidence,recordIntegrationEvidence,listIntegrationEvidence,summarizeIntegrationEvidence} from "../integration-ledger.js";
function memoryStorage(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};}
test("ledger records bounded metadata without request or output payloads",()=>{
 const storage=memoryStorage();
 const result=recordIntegrationEvidence({toolName:"github_get_file",category:"github",status:"success",peerOrigin:"https://api.github.com/path?token=secret",durationMs:24},storage);
 assert.equal(result.saved,true);
 const item=listIntegrationEvidence({},storage).entries[0];
 assert.equal(item.peerOrigin,"https://api.github.com");
 assert.equal("requestBody" in item,false);
 assert.equal("output" in item,false);
});
test("invalid statuses and tool names are rejected",()=>{
 assert.equal(normalizeIntegrationEvidence({toolName:"",status:"success"}),null);
 assert.equal(normalizeIntegrationEvidence({toolName:"x",status:"completed"}),null);
});
test("origin credentials and non-http origins are excluded",()=>{
 const item=normalizeIntegrationEvidence({toolName:"browser_open_page",status:"success",peerOrigin:"https://user:pass@example.test"});
 assert.equal(item.peerOrigin,"");
});
test("ledger retains at most 200 events and returns newest first",()=>{
 const storage=memoryStorage();
 for(let i=0;i<205;i++) recordIntegrationEvidence({toolName:"test_"+i,status:"success",timestamp:1700000000000+i},storage);
 const result=listIntegrationEvidence({limit:500},storage);
 assert.equal(result.total,200);
 assert.equal(result.entries.length,200);
 assert.equal(result.entries[0].toolName,"test_204");
});
test("summary aggregates actual recorded outcomes by category and tool",()=>{
 const storage=memoryStorage();
 recordIntegrationEvidence({toolName:"github_get_file",category:"github",status:"success"},storage);
 recordIntegrationEvidence({toolName:"github_get_file",category:"github",status:"error"},storage);
 const summary=summarizeIntegrationEvidence(storage);
 assert.equal(summary.total,2);
 assert.equal(summary.success,1);
 assert.equal(summary.error,1);
 assert.equal(summary.tools.github_get_file,2);
});
