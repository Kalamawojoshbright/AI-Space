import test from "node:test";
import assert from "node:assert/strict";
import {runProviderSmokeTest} from "../skills/agentify-website/runtime/provider-smoke-test.js";

test("sends one bounded non-streaming prompt and returns provider evidence without the key",async()=>{
  let request;
  const result=await runProviderSmokeTest({
    baseUrl:"https://api.example.test/v1/",
    apiKey:"secret-test-key",
    model:"sample-model",
    fetchImpl:async(url,options)=>{
      request={url,options};
      return {ok:true,status:200,json:async()=>({
        model:"sample-model-live",
        choices:[{message:{content:"AI Space connection verified."}}],
        usage:{prompt_tokens:12,completion_tokens:7}
      })};
    }
  });
  assert.equal(request.url,"https://api.example.test/v1/chat/completions");
  assert.equal(request.options.method,"POST");
  assert.equal(request.options.headers.Authorization,"Bearer secret-test-key");
  const body=JSON.parse(request.options.body);
  assert.equal(body.stream,false);
  assert.equal(body.max_tokens,24);
  assert.equal(body.model,"sample-model");
  assert.equal(body.messages[0].content,"Reply with exactly: AI Space connection verified.");
  assert.equal(result.ok,true);
  assert.equal(result.returnedModel,"sample-model-live");
  assert.equal(result.response,"AI Space connection verified.");
  assert.equal(JSON.stringify(result).includes("secret-test-key"),false);
});

test("rejects missing credentials and model before network access",async()=>{
  const never=()=>{throw new Error("network must not be called");};
  await assert.rejects(runProviderSmokeTest({baseUrl:"https://api.example.test/v1",model:"m",fetchImpl:never}),/API key/);
  await assert.rejects(runProviderSmokeTest({baseUrl:"https://api.example.test/v1",apiKey:"key",fetchImpl:never}),/model ID/);
});

test("allows HTTP only for loopback model servers",async()=>{
  const fake=async()=>({ok:true,status:200,json:async()=>({choices:[{message:{content:"local"}}]})});
  const result=await runProviderSmokeTest({baseUrl:"http://localhost:11434/v1",apiKey:"local-key",model:"qwen",fetchImpl:fake});
  assert.equal(result.response,"local");
  await assert.rejects(runProviderSmokeTest({baseUrl:"http://api.example.test/v1",apiKey:"key",model:"m",fetchImpl:fake}),/HTTPS/);
});

test("does not echo provider error bodies that might contain credentials",async()=>{
  await assert.rejects(runProviderSmokeTest({
    baseUrl:"https://api.example.test/v1",apiKey:"secret-test-key",model:"m",
    fetchImpl:async()=>({ok:false,status:401,text:async()=>"secret-test-key"})
  }),error=>error.message.includes("HTTP 401")&&!error.message.includes("secret-test-key"));
});

test("rejects empty or non-Chat-Completions responses",async()=>{
  await assert.rejects(runProviderSmokeTest({
    baseUrl:"https://api.example.test/v1",apiKey:"key",model:"m",
    fetchImpl:async()=>({ok:true,status:200,json:async()=>({choices:[]})})
  }),/no text completion/);
});
