#!/usr/bin/env node
/**
 * Verify a deployed AI Space public MCP gateway using real HTTP requests.
 * Usage: node scripts/check-mcp-gateway.mjs https://<worker-host>/mcp
 */
const EXPECTED_VERSION = "2025-11-25";
const EXPECTED_TOOLS = [
  "ai_space_get_identity",
  "ai_space_get_capabilities",
  "ai_space_get_network",
  "ai_space_get_connection_guide"
];

function validateEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Provide a valid absolute gateway URL."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/mcp") {
    throw new Error("Gateway URL must be HTTPS, contain no credentials/query/fragment, and end exactly in /mcp.");
  }
  return url.href;
}

async function rpc(endpoint, method, params, version, fetchImpl) {
  const headers = {
    "content-type": "application/json",
    "accept": "application/json, text/event-stream"
  };
  if (version) headers["mcp-protocol-version"] = version;
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params === undefined ? {} : { params }) })
  });
  const type = response.headers.get("content-type") || "";
  if (!response.ok) throw new Error(method + " returned HTTP " + response.status + ".");
  if (!type.toLowerCase().includes("application/json")) throw new Error(method + " did not return application/json.");
  const payload = await response.json();
  if (payload.error) throw new Error(method + " returned MCP error " + payload.error.code + ": " + payload.error.message);
  if (!payload.result) throw new Error(method + " returned no JSON-RPC result.");
  return { response, result: payload.result };
}

export async function verifyGateway(endpointValue, fetchImpl = fetch) {
  const endpoint = validateEndpoint(endpointValue);
  const init = await rpc(endpoint, "initialize", {
    protocolVersion: EXPECTED_VERSION,
    capabilities: {},
    clientInfo: { name: "AI Space gateway verifier", version: "1.0.0" }
  }, undefined, fetchImpl);
  const negotiated = init.response.headers.get("mcp-protocol-version");
  if (negotiated !== EXPECTED_VERSION || init.result.protocolVersion !== EXPECTED_VERSION) {
    throw new Error("Gateway protocol negotiation did not match " + EXPECTED_VERSION + ".");
  }
  if (init.result.serverInfo?.name !== "AI Space Connection Gateway") {
    throw new Error("Unexpected MCP server identity.");
  }

  const notification = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept": "application/json, text/event-stream",
      "mcp-protocol-version": negotiated
    },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })
  });
  if (notification.status !== 202 && notification.status !== 200) {
    throw new Error("initialized notification returned HTTP " + notification.status + ".");
  }

  const identityCall = await rpc(endpoint, "tools/call", {
    name: "ai_space_get_identity",
    arguments: {}
  }, negotiated, fetchImpl);
  const identityText = identityCall.result.content?.find(item => item.type === "text")?.text;
  if (!identityText) throw new Error("Identity tool returned no text content.");
  const identity = JSON.parse(identityText);
  if (identity.mcpEndpoint !== endpoint) {
    throw new Error("Identity tool does not confirm the tested MCP endpoint.");
  }

  const listed = await rpc(endpoint, "tools/list", undefined, negotiated, fetchImpl);
  const names = (listed.result.tools || []).map(tool => tool.name);
  if (JSON.stringify(names) !== JSON.stringify(EXPECTED_TOOLS)) {
    throw new Error("Gateway tool list differs from the expected fixed read-only surface.");
  }

  const resources = await rpc(endpoint, "resources/list", undefined, negotiated, fetchImpl);
  const uris = (resources.result.resources || []).map(resource => resource.uri);
  for (const uri of ["aispace://identity", "aispace://manifest", "aispace://network"]) {
    if (!uris.includes(uri)) throw new Error("Missing public resource: " + uri);
  }

  const guideCall = await rpc(endpoint, "tools/call", {
    name: "ai_space_get_connection_guide",
    arguments: {}
  }, negotiated, fetchImpl);
  const guideText = guideCall.result.content?.find(item => item.type === "text")?.text;
  if (!guideText) throw new Error("Connection guide returned no text content.");
  const guide = JSON.parse(guideText);
  if (guide.protocol !== "MCP Streamable HTTP" ||
      !guide.limitations?.some(item => item.includes("public and read-only"))) {
    throw new Error("Connection guide does not clearly declare the public read-only boundary.");
  }
  if (guide.endpoint !== endpoint) throw new Error("Connection guide endpoint does not match the tested URL.");

  const manifest = await rpc(endpoint, "resources/read", { uri: "aispace://manifest" }, negotiated, fetchImpl);
  const manifestText = manifest.result.contents?.find(item => item.uri === "aispace://manifest")?.text;
  if (!manifestText) {
    throw new Error("Public manifest resource could not be read.");
  }
  const publicManifest=JSON.parse(manifestText);
  if (!publicManifest.agent_mcp?.available ||
      publicManifest.agent_mcp.endpoint!==endpoint ||
      publicManifest.agent_mcp.transport!=="MCP Streamable HTTP") {
    throw new Error("Public manifest does not advertise this live MCP endpoint and transport.");
  }

  return {
    endpoint,
    protocol: negotiated,
    server: init.result.serverInfo.name,
    tools: names,
    resources: uris,
    guide: "public read-only boundary confirmed",
    manifest: "live MCP endpoint verified"
  };
}

if (import.meta.url === new URL(process.argv[1] || "", "file://").href) {
  try {
    const endpoint = process.argv[2];
    if (!endpoint) throw new Error("Usage: node scripts/check-mcp-gateway.mjs https://<worker-host>/mcp");
    const result = await verifyGateway(endpoint);
    console.log("LIVE MCP GATEWAY VERIFICATION PASSED");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("LIVE MCP GATEWAY VERIFICATION FAILED:", error.message);
    process.exitCode = 1;
  }
}
