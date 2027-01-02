// Small, explicit BYOK smoke test. This sends one short prompt to the selected
// provider and never stores, logs, or returns the visitor's API key.
export async function runProviderSmokeTest({baseUrl,apiKey,model,fetchImpl=globalThis.fetch,signal}={}){
  const key=String(apiKey||"").trim();
  const modelId=String(model||"").trim();
  if(!key||key==="demo") throw new Error("Enter a real provider API key first.");
  if(!modelId) throw new Error("Enter the exact model ID before testing generation.");
  if(typeof fetchImpl!=="function") throw new Error("This browser cannot make provider requests.");
  let endpoint;
  try{
    endpoint=new URL(String(baseUrl||"").trim());
  }catch{
    throw new Error("Enter a valid Provider URL.");
  }
  const localHost=["localhost","127.0.0.1","[::1]"].includes(endpoint.hostname);
  if((endpoint.protocol!=="https:"&&!(endpoint.protocol==="http:"&&localHost))||
    endpoint.username||endpoint.password||endpoint.search||endpoint.hash){
    throw new Error("Use an HTTPS provider URL. HTTP is allowed only for a local model on this device.");
  }
  endpoint.pathname=endpoint.pathname.replace(/\/$/,"")+"/chat/completions";
  const response=await fetchImpl(endpoint.toString(),{
    method:"POST",
    cache:"no-store",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({
      model:modelId,
      messages:[{role:"user",content:"Reply with exactly: AI Space connection verified."}],
      max_tokens:24,
      temperature:0,
      stream:false
    }),
    signal:signal||AbortSignal.timeout(20000)
  });
  if(!response.ok){
    // Do not echo provider response bodies: a badly configured proxy could reflect secrets.
    throw new Error("Provider generation test failed with HTTP "+response.status+". Check the provider, key, model and account quota.");
  }
  let data;
  try{data=await response.json();}catch{throw new Error("Provider responded, but its generation reply was not valid JSON.");}
  const choice=data?.choices?.[0];
  const text=choice?.message?.content;
  if(typeof text!=="string"||!text.trim()) throw new Error("Provider returned no text completion. Check that the selected model supports Chat Completions.");
  return {
    ok:true,
    requestedModel:modelId,
    returnedModel:typeof data.model==="string"?data.model:"",
    response:text.trim().slice(0,500),
    usage:data.usage&&typeof data.usage==="object"?{
      prompt_tokens:Number.isFinite(data.usage.prompt_tokens)?data.usage.prompt_tokens:null,
      completion_tokens:Number.isFinite(data.usage.completion_tokens)?data.usage.completion_tokens:null
    }:null
  };
}
