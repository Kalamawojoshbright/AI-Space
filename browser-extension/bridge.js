const REQUEST_SOURCE = "AI_SPACE_BROWSER_BRIDGE";
const RESPONSE_SOURCE = "AI_SPACE_BROWSER_BRIDGE_RESULT";

window.addEventListener("message", event => {
  if (event.source !== window || event.origin !== location.origin || event.data?.source !== REQUEST_SOURCE) return;
  const {id, action, args} = event.data;
  if (typeof id !== "string" || typeof action !== "string") return;
  chrome.runtime.sendMessage({type:"AI_SPACE_BROWSER_REQUEST", id, action, args:args || {}})
    .then(reply => window.postMessage({
      source:RESPONSE_SOURCE,
      id,
      ok:reply?.ok === true,
      result:reply?.result,
      error:reply?.error
    }, location.origin))
    .catch(error => window.postMessage({
      source:RESPONSE_SOURCE,
      id,
      ok:false,
      error:error?.message || "Browser companion is unavailable."
    }, location.origin));
});
