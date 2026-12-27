const AI_SPACE_ORIGIN = "https://ai-space-6xp.pages.dev";
const site = document.getElementById("site");
const status = document.getElementById("status");
const connect = document.getElementById("connect");
const disconnect = document.getElementById("disconnect");

async function activeTab() {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab?.id || !tab.url) throw new Error("No normal website tab is active.");
  const url = new URL(tab.url);
  if (!["https:","http:"].includes(url.protocol) || url.origin === AI_SPACE_ORIGIN) {
    throw new Error("Open the website you want AI Space to use, not an internal browser page or the AI Space tab.");
  }
  return {tab,url};
}
async function refresh() {
  try {
    const {tab,url} = await activeTab();
    site.textContent = "Current website: " + url.origin;
    const saved = await chrome.storage.session.get(["connectedOrigin","connectedTabId"]);
    status.textContent = saved.connectedOrigin
      ? "Connected website: " + saved.connectedOrigin + (saved.connectedTabId === tab.id ? " (this tab)" : "")
      : "No website connected yet.";
  } catch (error) {
    site.textContent = error.message;
    connect.disabled = true;
  }
}
connect.addEventListener("click", async () => {
  connect.disabled = true;
  try {
    const {tab,url} = await activeTab();
    const pattern = url.origin + "/*";
    const granted = await chrome.permissions.request({origins:[pattern]});
    if (!granted) throw new Error("Website access was not granted.");
    const saved = await chrome.storage.session.get(["allowedOrigins","managedTabIds"]);
    const origins = new Set(saved.allowedOrigins || []);
    origins.add(url.origin);
    const tabs = new Set(saved.managedTabIds || []);
    tabs.add(tab.id);
    await chrome.storage.session.set({
      connectedOrigin:url.origin,
      connectedTabId:tab.id,
      allowedOrigins:[...origins],
      managedTabIds:[...tabs]
    });
    status.textContent = "Connected. AI Space can now read this tab and navigate within " + url.origin + ".";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    connect.disabled = false;
  }
});
disconnect.addEventListener("click", async () => {
  try {
    const saved = await chrome.storage.session.get(["allowedOrigins"]);
    const origins = saved.allowedOrigins || [];
    if (origins.length) await chrome.permissions.remove({origins:origins.map(origin => origin + "/*")});
    await chrome.storage.session.remove(["connectedOrigin","connectedTabId","allowedOrigins","managedTabIds"]);
    status.textContent = "Disconnected. Website permissions were revoked.";
  } catch (error) {
    status.textContent = "Could not disconnect: " + error.message;
  }
});
refresh();
