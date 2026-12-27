const AI_SPACE_ORIGIN = "https://ai-space-6xp.pages.dev";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  let senderOrigin = "";
  try { senderOrigin = new URL(sender.url || "").origin; } catch {}
  if (senderOrigin !== AI_SPACE_ORIGIN || message?.type !== "AI_SPACE_BROWSER_REQUEST") return false;
  handleRequest(message).then(
    result => sendResponse({ok:true,result}),
    error => sendResponse({ok:false,error:error?.message || "Browser action failed."})
  );
  return true;
});

async function savedState() {
  return chrome.storage.session.get(["connectedOrigin","connectedTabId","allowedOrigins","managedTabIds"]);
}
function checkedUrl(value, base) {
  const url = new URL(value, base);
  if (!["https:","http:"].includes(url.protocol) || url.username || url.password) throw new Error("Only public HTTP or HTTPS pages without embedded credentials are supported.");
  return url;
}
async function assertOriginPermission(origin, allowedOrigins) {
  if (!(allowedOrigins || []).includes(origin)) {
    throw new Error("I need permission for " + origin + ". Open that website in a tab, select the AI Space Browser Companion icon, and choose Connect this website.");
  }
  const granted = await chrome.permissions.contains({origins:[origin + "/*"]});
  if (!granted) throw new Error("Website permission for " + origin + " is not active. Reconnect it in the extension popup.");
}
async function authorizedTab(tabId) {
  const state = await savedState();
  const id = tabId || state.connectedTabId;
  if (!id) throw new Error("No website tab is connected. Open a website and connect it with the extension popup.");
  const tab = await chrome.tabs.get(id);
  const url = checkedUrl(tab.url);
  const managed = new Set(state.managedTabIds || []);
  if (id !== state.connectedTabId && !managed.has(id)) throw new Error("That tab was not opened or connected by the visitor.");
  await assertOriginPermission(url.origin, state.allowedOrigins);
  return {tab,state,url};
}

function inspectPage(action, args) {
  const links = () => Array.from(document.querySelectorAll("a[href]")).slice(0,100).map(a => ({
    text:(a.innerText || a.getAttribute("aria-label") || "").trim().slice(0,180),
    href:a.href,
    sameOrigin:(() => {try{return new URL(a.href).origin===location.origin}catch{return false}})()
  }));
  if (action === "read") {
    return {
      title:document.title,
      url:location.href,
      origin:location.origin,
      text:(document.body?.innerText || "").slice(0,12000),
      links:links().filter(link => link.text || link.href).slice(0,50)
    };
  }
  if (action === "click") {
    const target = new URL(args.href, location.href);
    if (target.origin !== location.origin || !["https:","http:"].includes(target.protocol)) throw new Error("I can click only links on the currently authorized website.");
    const anchor = Array.from(document.querySelectorAll("a[href]")).find(a => a.href === target.href);
    if (!anchor) throw new Error("I could not find that exact link on the current page.");
    if (anchor.target && anchor.target !== "_self") throw new Error("This link opens a separate browsing context; use an explicit open-page action instead.");
    anchor.click();
    return {clicked:true,href:target.href,text:(anchor.innerText || "").trim().slice(0,180)};
  }
  throw new Error("Unsupported page action.");
}

async function waitForTab(tabId, timeoutMs=20000) {
  const current = await chrome.tabs.get(tabId);
  if (current.status === "complete") return current;
  return new Promise((resolve,reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error("The website did not finish loading before the browser timeout."));
    }, timeoutMs);
    function listener(updatedId, info, tab) {
      if (updatedId === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(tab);
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}
async function runPage(tabId, action, args={}) {
  const result = await chrome.scripting.executeScript({target:{tabId},func:inspectPage,args:[action,args]});
  return result?.[0]?.result;
}
async function addManagedTab(tabId) {
  const state = await savedState();
  const tabs = new Set(state.managedTabIds || []);
  tabs.add(tabId);
  await chrome.storage.session.set({managedTabIds:[...tabs]});
}
async function openAuthorized(urlValue) {
  const state = await savedState();
  const url = checkedUrl(urlValue);
  await assertOriginPermission(url.origin,state.allowedOrigins);
  const tab = await chrome.tabs.create({url:url.href,active:false});
  await addManagedTab(tab.id);
  await waitForTab(tab.id);
  return {tabId:tab.id,...await runPage(tab.id,"read",{})};
}
async function handleRequest(message) {
  const args = message.args || {};
  if (message.action === "status") {
    const state = await savedState();
    if (!state.connectedTabId) return {connected:false,allowedOrigins:state.allowedOrigins || []};
    try {
      const {tab,url} = await authorizedTab(state.connectedTabId);
      return {connected:true,tabId:tab.id,url:url.href,title:tab.title,origin:url.origin,allowedOrigins:state.allowedOrigins || []};
    } catch (error) {
      return {connected:false,message:error.message,allowedOrigins:state.allowedOrigins || []};
    }
  }
  if (message.action === "list_tabs") {
    const state = await savedState();
    const ids = new Set([state.connectedTabId,...(state.managedTabIds || [])].filter(Boolean));
    const tabs = [];
    for (const id of ids) {
      try {
        const {tab,url} = await authorizedTab(id);
        tabs.push({tabId:id,url:url.href,title:tab.title,active:tab.active});
      } catch {}
    }
    return {tabs};
  }
  if (message.action === "open_page") return openAuthorized(args.url);
  if (message.action === "search_web") {
    const query = String(args.query || "").trim();
    if (query.length < 2 || query.length > 300) throw new Error("Search query must contain 2–300 characters.");
    return openAuthorized("https://www.google.com/search?q=" + encodeURIComponent(query));
  }
  const {tab,url} = await authorizedTab(args.tabId);
  if (message.action === "read_page") return {tabId:tab.id,...await runPage(tab.id,"read",{})};
  if (message.action === "click_link") return {tabId:tab.id,origin:url.origin,...await runPage(tab.id,"click",{href:args.href})};
  if (message.action === "navigate_same_site") {
    const target = checkedUrl(args.url,url.href);
    if (target.origin !== url.origin) throw new Error("Navigation is limited to the same website origin. Connect the new website in the extension popup first.");
    await chrome.tabs.update(tab.id,{url:target.href});
    await waitForTab(tab.id);
    return {tabId:tab.id,...await runPage(tab.id,"read",{})};
  }
  throw new Error("Unknown AI Space browser action.");
}
