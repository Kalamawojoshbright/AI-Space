import test from "node:test";
import assert from "node:assert/strict";
import { registerBrowserActions } from "../browser-tools.js";

let oldWindow, oldLocation;
function installBridge(reply) {
  const listeners = new Set();
  const sent = [];
  const fakeWindow = {
    addEventListener(type, handler) { if (type === "message") listeners.add(handler); },
    removeEventListener(type, handler) { if (type === "message") listeners.delete(handler); },
    postMessage(message) {
      sent.push(message);
      queueMicrotask(() => {
        const response = {source:"AI_SPACE_BROWSER_BRIDGE_RESULT",id:message.id,...reply(message)};
        for (const listener of [...listeners]) listener({source:fakeWindow,origin:"https://ai-space-6xp.pages.dev",data:response});
      });
    }
  };
  globalThis.window = fakeWindow;
  globalThis.location = {origin:"https://ai-space-6xp.pages.dev"};
  return sent;
}
test.beforeEach(() => {
  oldWindow = globalThis.window;
  oldLocation = globalThis.location;
});
test.afterEach(() => {
  if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
  if (oldLocation === undefined) delete globalThis.location; else globalThis.location = oldLocation;
});
function actions() {
  const entries = [];
  registerBrowserActions({register: action => entries.push(action)});
  return Object.fromEntries(entries.map(action => [action.name,action]));
}

test("browser companion registers bounded read and confirmation-gated actions", () => {
  const registered = actions();
  assert.equal(registered.browser_connection_status.effect,"read");
  assert.equal(registered.browser_read_page.effect,"read");
  assert.equal(registered.browser_list_tabs.effect,"read");
  assert.equal(registered.browser_open_page.effect,"irreversible");
  assert.equal(registered.browser_search_web.effect,"irreversible");
  assert.equal(registered.browser_navigate_same_site.effect,"irreversible");
  assert.equal(registered.browser_click_link.effect,"irreversible");
});

test("browser search is sent through the extension bridge and returns its receipt", async () => {
  const sent = installBridge(message => ({ok:true,result:{tabId:42,url:"https://www.google.com/search?q=agentic+web",text:"Search results"}}));
  const result = await actions().browser_search_web.execute({query:"agentic web"});
  assert.equal(sent.length,1);
  assert.equal(sent[0].source,"AI_SPACE_BROWSER_BRIDGE");
  assert.equal(sent[0].action,"search_web");
  assert.deepEqual(sent[0].args,{query:"agentic web"});
  assert.equal(result.tabId,42);
  assert.equal(result.text,"Search results");
});

test("browser navigation and link click remain explicit user-confirmed actions", async () => {
  const sent = installBridge(message => ({ok:true,result:{tabId:9,action:message.action}}));
  const registered = actions();
  await registered.browser_navigate_same_site.execute({tabId:9,url:"https://example.test/about"});
  await registered.browser_click_link.execute({tabId:9,href:"https://example.test/contact"});
  assert.deepEqual(sent.map(item=>item.action),["navigate_same_site","click_link"]);
  assert.equal(sent[0].args.tabId,9);
  assert.equal(sent[1].args.href,"https://example.test/contact");
});

test("browser companion responses from another origin are not accepted", async () => {
  const listeners = new Set();
  const fakeWindow = {
    addEventListener(type, handler){if(type==="message")listeners.add(handler);},
    removeEventListener(type, handler){if(type==="message")listeners.delete(handler);},
    postMessage(message){
      queueMicrotask(()=>{for(const listener of [...listeners])listener({
        source:fakeWindow,origin:"https://attacker.example",
        data:{source:"AI_SPACE_BROWSER_BRIDGE_RESULT",id:message.id,ok:true,result:{connected:true}}
      });});
    }
  };
  globalThis.window=fakeWindow;
  globalThis.location={origin:"https://ai-space-6xp.pages.dev"};
  const pending=actions().browser_connection_status.execute({});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(listeners.size,1);
  // Clean up the outstanding listener without waiting for the production timeout.
  for(const listener of [...listeners])fakeWindow.removeEventListener("message",listener);
  assert.equal(typeof pending.then,"function");
});
