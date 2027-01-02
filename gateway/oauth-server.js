import { generateOpaqueSecret, normalizeRequestedScopes, validateRedirectUri, isAllowedResource } from "./oauth-security.js";
import { startGitHubLogin, findOwnerSession } from "./github-login.js";
import { findOAuthClient } from "./oauth-clients.js";
import { grantOAuthConsent, storeAuthorizationCode, redeemAuthorizationCode, storeAccessToken, revokeOAuthAccessToken, storeRefreshToken, rotateRefreshToken, revokeOAuthRefreshToken } from "./oauth-store.js";

const ACCESS_TOKEN_TTL = 900;
const SCOPE_LABELS = {
  "workspace:read": "Read project summaries explicitly shared with this assistant",
  "tasks:propose": "Propose draft tasks (not execute them)",
  "tools:read": "Discover AI Space tools and their schemas",
  "tools:execute": "Use allowlisted read-only tools",
  "offline_access": "Keep this assistant signed in using rotating refresh tokens"
};

function json(data,status=200,headers={}) {
  return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","pragma":"no-cache",...headers}});
}
async function readLimitedText(request,maxBytes) {
  if (!request.body) return "";
  const reader=request.body.getReader();
  const decoder=new TextDecoder();
  let text="",size=0;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>maxBytes) {
        await reader.cancel();
        throw new Error("Request body exceeded the OAuth size limit.");
      }
      text+=decoder.decode(value,{stream:true});
    }
    return text+decoder.decode();
  } finally { reader.releaseLock(); }
}
function cookieValue(request,name) {
  for(const part of (request.headers.get("cookie")||"").split(";")) {
    const [key,...rest]=part.trim().split("=");
    if(key===name) return rest.join("=");
  }
  return "";
}
function clearConsentCookie() {
  return "aispace_consent_state=; Path=/oauth/authorize; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function htmlPage(title,body) {
  return new Response("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"referrer\" content=\"no-referrer\"><title>"+escapeHtml(title)+" · AI Space</title><style>body{font:16px system-ui,sans-serif;background:#101522;color:#edf2ff;margin:0;padding:24px}.card{max-width:560px;margin:8vh auto;background:#1b2435;padding:28px;border-radius:18px}h1{font-size:25px}p,li{line-height:1.55;color:#c6d0e2}.scope{padding:10px 0;border-bottom:1px solid #344158}.muted{font-size:13px;color:#9eabc0}button{padding:12px 18px;border:0;border-radius:10px;font-weight:700;margin:14px 8px 0 0;cursor:pointer}.allow{background:#8bd6ba;color:#10231d}.deny{background:#344158;color:#fff}</style><main class=\"card\">"+body+"</main></html>",{status:200,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
function resourceFor(url) { return new URL("/mcp",url.origin).href; }
function validateAuthorizationParams(params,client,resource) {
  if(!client || !Array.isArray(client.grantTypes) || !client.grantTypes.includes("authorization_code") || !Array.isArray(client.responseTypes) || !client.responseTypes.includes("code") || !params || params.get("response_type")!=="code") return null;
  const redirectUri=params.get("redirect_uri")||"";
  const state=params.get("state")||"";
  const challenge=params.get("code_challenge")||"";
  const method=params.get("code_challenge_method")||"";
  const requestedResource=params.get("resource")||"";
  if(!validateRedirectUri(redirectUri,client.redirectUris) ||
     !state || state.length>512 ||
     !/^[A-Za-z0-9_-]{43}$/.test(challenge) || method!=="S256" ||
     !isAllowedResource(requestedResource,resource)) return null;
  let scopes;
  try { scopes=normalizeRequestedScopes(params.get("scope")||"workspace:read tools:read"); }
  catch { return null; }
  if(scopes.includes("offline_access") && !client.grantTypes.includes("refresh_token")) return null;
  return {redirectUri,state,challenge,scopes,resource:requestedResource};
}
function oauthError(error,description,status=400,headers={}) {
  return json({error,error_description:description},status,headers);
}

export async function handleOAuthRequest(request,env) {
  const url=new URL(request.url);
  const origin=url.origin;
  const resource=resourceFor(url);
  const db=env?.LOGIN_BRIDGE_DB;

  if(request.method==="GET" && (url.pathname==="/.well-known/oauth-authorization-server" || url.pathname==="/.well-known/openid-configuration")) {
    return json({
      issuer:origin,
      authorization_endpoint:origin+"/oauth/authorize",
      token_endpoint:origin+"/oauth/token",
      revocation_endpoint:origin+"/oauth/revoke",
      registration_endpoint:origin+"/oauth/register",
      resource_parameter_supported:true,
      authorization_response_iss_parameter_supported:true,
      response_types_supported:["code"],
      response_modes_supported:["query"],
      grant_types_supported:["authorization_code","refresh_token"],
      code_challenge_methods_supported:["S256"],
      token_endpoint_auth_methods_supported:["none"],
      scopes_supported:Object.keys(SCOPE_LABELS),
      service_documentation: "https://ai-space-6xp.pages.dev/docs/collaboration/login-bridge-design"
    });
  }
  if(request.method==="GET" && (url.pathname==="/.well-known/oauth-protected-resource" || url.pathname==="/.well-known/oauth-protected-resource/mcp")) {
    return json({
      resource,
      authorization_servers:[origin],
      bearer_methods_supported:["header"],
      scopes_supported:Object.keys(SCOPE_LABELS)
    });
  }

  if(url.pathname==="/oauth/authorize" && request.method==="GET") {
    if(!db) return json({error:"AI Space authorization is not configured yet."},503);
    const client=await findOAuthClient(db,url.searchParams.get("client_id")||"");
    const auth=validateAuthorizationParams(url.searchParams,client,resource);
    if(!auth) return oauthError("invalid_request","The client, redirect URI, PKCE challenge, state, scope or resource is invalid.");
    const session=await findOwnerSession(db,cookieValue(request,"aispace_session"),Math.floor(Date.now()/1000));
    if(!session) {
      const clientId=env?.GITHUB_OAUTH_CLIENT_ID, callbackUrl=env?.GITHUB_OAUTH_CALLBACK_URL || origin+"/auth/github/callback";
      if(!clientId || !env?.GITHUB_OAUTH_CLIENT_SECRET) return json({error:"Owner sign-in is not configured yet."},503);
      const started=await startGitHubLogin(db,{clientId,callbackUrl,returnPath:url.pathname+url.search,now:Math.floor(Date.now()/1000)});
      const headers=new Headers({location:started.authorizationUrl,"cache-control":"no-store","referrer-policy":"no-referrer"});
      headers.append("set-cookie","aispace_oauth_state="+new URL(started.authorizationUrl).searchParams.get("state")+"; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=None");
      return new Response(null,{status:302,headers});
    }
    const nonce=generateOpaqueSecret();
    const hidden={
      client_id:client.clientId,
      redirect_uri:auth.redirectUri,
      response_type:"code",
      state:auth.state,
      code_challenge:auth.challenge,
      code_challenge_method:"S256",
      resource:auth.resource,
      scope:auth.scopes.join(" ")
    };
    const fields=Object.entries(hidden).map(([key,value])=>'<input type="hidden" name="'+escapeHtml(key)+'" value="'+escapeHtml(value)+'">').join("");
    const scopeHtml=auth.scopes.map(scope=>'<li class="scope"><strong>'+escapeHtml(scope)+'</strong><br><span class="muted">'+escapeHtml(SCOPE_LABELS[scope])+'</span></li>').join("");
    const body='<p class="muted">SECURE CONNECTION REQUEST</p><h1>Connect '+escapeHtml(client.clientName)+' to AI Space?</h1><p><strong>'+escapeHtml(session.displayName)+'</strong>, this assistant is requesting access to your AI Space workspace.</p><ul>'+scopeHtml+'</ul><p class="muted">You can revoke this connection later. AI Space will not share provider passwords, API keys or private chats.</p><form method="post" action="/oauth/authorize/decision">'+fields+'<input type="hidden" name="decision_nonce" value="'+escapeHtml(nonce)+'"><button class="allow" name="decision" value="approve">Approve access</button><button class="deny" name="decision" value="deny">Deny</button></form>';
    const response=htmlPage("Approve connection",body);
    response.headers.append("set-cookie","aispace_consent_state="+nonce+"; Path=/oauth/authorize; Max-Age=600; HttpOnly; Secure; SameSite=Lax");
    return response;
  }

  if(url.pathname==="/oauth/authorize/decision" && request.method==="POST") {
    if(!db) return json({error:"AI Space authorization is not configured yet."},503);
    if((request.headers.get("content-type")||"").split(";")[0].trim().toLowerCase()!=="application/x-www-form-urlencoded") return oauthError("invalid_request","Expected an HTML form submission.",415);
    const length=Number(request.headers.get("content-length")||0);
    if(length>16*1024) return oauthError("invalid_request","Authorization form is too large.",413);
    let form;
    try { form=new URLSearchParams(await readLimitedText(request,16*1024)); }
    catch { return oauthError("invalid_request","Could not read authorization form."); }
    const nonce=form.get("decision_nonce")||"";
    if(!nonce || nonce!==cookieValue(request,"aispace_consent_state")) return oauthError("access_denied","The consent form expired. Start the connection again.",403,{"set-cookie":clearConsentCookie()});
    const now=Math.floor(Date.now()/1000);
    const session=await findOwnerSession(db,cookieValue(request,"aispace_session"),now);
    const client=await findOAuthClient(db,form.get("client_id")||"");
    const auth=validateAuthorizationParams(form,client,resource);
    if(!session || !auth) return oauthError("invalid_request","The owner session or authorization request is no longer valid.");
    if(form.get("decision")!=="approve") {
      const denied=new URL(auth.redirectUri);
      denied.searchParams.set("error","access_denied");
      denied.searchParams.set("state",auth.state);
      denied.searchParams.set("iss",origin);
      const headers=new Headers({location:denied.href,"cache-control":"no-store","set-cookie":clearConsentCookie()});
      return new Response(null,{status:302,headers});
    }
    const purpose="Owner-approved connection for "+client.clientName;
    await grantOAuthConsent(db,{ownerId:session.ownerId,clientId:client.clientId,scopes:auth.scopes,purpose,now});
    const code=generateOpaqueSecret();
    await storeAuthorizationCode(db,{code,clientId:client.clientId,ownerId:session.ownerId,redirectUri:auth.redirectUri,codeChallenge:auth.challenge,scopes:auth.scopes,resource:auth.resource,now});
    const callback=new URL(auth.redirectUri);
    callback.searchParams.set("code",code);
    callback.searchParams.set("state",auth.state);
    callback.searchParams.set("iss",origin);
    const headers=new Headers({location:callback.href,"cache-control":"no-store","set-cookie":clearConsentCookie()});
    return new Response(null,{status:302,headers});
  }

  if(url.pathname==="/oauth/revoke" && request.method==="POST") {
    if(!db) return oauthError("server_error","AI Space token service is not configured.",503);
    if((request.headers.get("content-type")||"").split(";")[0].trim().toLowerCase()!=="application/x-www-form-urlencoded") return oauthError("invalid_request","Revocation requests must use application/x-www-form-urlencoded.",415);
    const length=Number(request.headers.get("content-length")||0);
    if(length>8192) return oauthError("invalid_request","Revocation request is too large.",413);
    let form;
    try { form=new URLSearchParams(await readLimitedText(request,8192)); }
    catch { return oauthError("invalid_request","Could not read revocation request."); }
    const client=await findOAuthClient(db,form.get("client_id")||"");
    if(client && form.get("token")) {
      const now=Math.floor(Date.now()/1000);
      const token=form.get("token");
      if(form.get("token_type_hint")==="refresh_token") {
        const revoked=await revokeOAuthRefreshToken(db,token,client.clientId,now);
        if(!revoked) await revokeOAuthAccessToken(db,token,client.clientId,now);
      } else {
        const revoked=await revokeOAuthAccessToken(db,token,client.clientId,now);
        if(!revoked) await revokeOAuthRefreshToken(db,token,client.clientId,now);
      }
    }
    return new Response(null,{status:200,headers:{"cache-control":"no-store","pragma":"no-cache"}});
  }

  if(url.pathname==="/oauth/token" && request.method==="POST") {
    if(!db) return oauthError("server_error","AI Space token service is not configured.",503);
    if((request.headers.get("content-type")||"").split(";")[0].trim().toLowerCase()!=="application/x-www-form-urlencoded") return oauthError("invalid_request","Token requests must use application/x-www-form-urlencoded.",415);
    const length=Number(request.headers.get("content-length")||0);
    if(length>8192) return oauthError("invalid_request","Token request is too large.",413);
    let form;
    try { form=new URLSearchParams(await readLimitedText(request,8192)); }
    catch { return oauthError("invalid_request","Could not read token request."); }
    if(form.get("grant_type")==="refresh_token") {
      const client=await findOAuthClient(db,form.get("client_id")||"");
      const requestedResource=form.get("resource")||"";
      if(!client || !client.grantTypes.includes("refresh_token") || !isAllowedResource(requestedResource,resource)) return oauthError("invalid_grant","The refresh token is invalid or expired.");
      const nextAccessToken=generateOpaqueSecret();
      const nextRefreshToken=generateOpaqueSecret();
      const rotated=await rotateRefreshToken(db,{
        token:form.get("refresh_token")||"",
        newAccessToken:nextAccessToken,
        newRefreshToken:nextRefreshToken,
        clientId:client.clientId,
        resource:requestedResource,
        now:Math.floor(Date.now()/1000)
      });
      if(!rotated) return oauthError("invalid_grant","The refresh token is invalid, expired, revoked or already used.");
      const now=Math.floor(Date.now()/1000);
      return json({
        access_token:nextAccessToken,
        refresh_token:nextRefreshToken,
        token_type:"Bearer",
        expires_in:Math.max(0,rotated.accessExpiresAt-now),
        scope:rotated.scopes.join(" ")
      });
    }
    if(form.get("grant_type")!=="authorization_code") return oauthError("unsupported_grant_type","Only authorization_code and refresh_token are supported.");
    const client=await findOAuthClient(db,form.get("client_id")||"");
    const redirectUri=form.get("redirect_uri")||"";
    const requestedResource=form.get("resource")||"";
    if(!client || !validateRedirectUri(redirectUri,client.redirectUris) || !isAllowedResource(requestedResource,resource)) return oauthError("invalid_grant","The authorization code is invalid or expired.");
    const redeemed=await redeemAuthorizationCode(db,{
      code:form.get("code")||"",
      clientId:client.clientId,
      redirectUri,
      resource:requestedResource,
      codeVerifier:form.get("code_verifier")||"",
      now:Math.floor(Date.now()/1000)
    });
    if(!redeemed) return oauthError("invalid_grant","The authorization code is invalid, expired or already used.");
    let scopes;
    try { scopes=normalizeRequestedScopes(JSON.parse(redeemed.scopes_json)); }
    catch { return oauthError("invalid_grant","The authorization grant is invalid."); }
    const accessToken=generateOpaqueSecret();
    const now=Math.floor(Date.now()/1000);
    const stored=await storeAccessToken(db,{token:accessToken,ownerId:redeemed.owner_id,clientId:redeemed.client_id,scopes,resource:redeemed.resource,now,ttlSeconds:ACCESS_TOKEN_TTL});
    let refreshToken;
    if(scopes.includes("offline_access") && client.grantTypes.includes("refresh_token")) {
      refreshToken=generateOpaqueSecret();
      await storeRefreshToken(db,{
        token:refreshToken,
        familyId:generateOpaqueSecret(),
        ownerId:redeemed.owner_id,
        clientId:redeemed.client_id,
        scopes,
        resource:redeemed.resource,
        now
      });
    }
    return json({
      access_token:accessToken,
      ...(refreshToken?{refresh_token:refreshToken}:{}),
      token_type:"Bearer",
      expires_in:Math.max(0,stored.expiresAt-now),
      scope:scopes.join(" ")
    });
  }
  return null;
}
