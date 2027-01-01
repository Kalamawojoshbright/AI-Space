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

  const listed = await rpc(endpoint, "tools/list", undefined, negotiated, fetchImpl);
  const names = (listed.result.tools || []).map(tool => tool.name);
  if (JSON.stringify(names) !== JSON.stringify(EXPECTED_TOOLS)) {
    throw new Error("Gateway tool list differs from the expected fixed read-only surface.");
  }

  const resources = await rpc(endpoint, "resources/list", undefined, negotiated, fetchImpl);
  const uris = (resources.result.resources || []).map(resource => resource.uri);
  const expectedResources = ["aispace://identity", "aispace://manifest", "aispace://network"];
  if (JSON.stringify(uris) !== JSON.stringify(expectedResources)) {
    throw new Error("Gateway resource list differs from the expected public read-only surface.");
  }

  async function readToolJson(name) {
    const response = await rpc(endpoint, "tools/call", {name, arguments: {}}, negotiated, fetchImpl);
    if (response.result.isError) throw new Error(name + " reported a tool error.");
    const value = response.result.content?.find(item => item.type === "text")?.text;
    if (!value) throw new Error(name + " returned no text content.");
    try { return JSON.parse(value); }
    catch { throw new Error(name + " returned invalid JSON content."); }
  }

  const identity = await readToolJson("ai_space_get_identity");
  if (identity.name !== "AI Space" || identity.mcpEndpoint !== endpoint ||
      identity.connectionMode !== "public-read-only-discovery") {
    throw new Error("Identity tool does not confirm the tested live read-only endpoint.");
  }

  const capabilities = await readToolJson("ai_space_get_capabilities");
  const capabilityChecks = {
    liveAvailable: capabilities.mcpAvailable === true,
    endpointMatches: capabilities.mcpEndpoint === endpoint,
    readOnlyMode: capabilities.connectionMode === "public-read-only-discovery",
    privateWorkspaceBoundary: Array.isArray(capabilities.limitations) &&
      capabilities.limitations.some(item => typeof item === "string" && item.includes("private browser workspace")),
    externalWriteBoundary: Array.isArray(capabilities.limitations) &&
      capabilities.limitations.some(item => typeof item === "string" && item.includes("changes external systems"))
  };
  if (Object.values(capabilityChecks).some(value => value !== true)) {
    throw new Error("Capabilities tool failed live/read-only checks: " +
      Object.entries(capabilityChecks).filter(([, passed]) => !passed).map(([name]) => name).join(", ") +
      ". Safe response summary: " + JSON.stringify({
        mcpAvailable: capabilities.mcpAvailable ?? null,
        mcpEndpoint: typeof capabilities.mcpEndpoint === "string" ? capabilities.mcpEndpoint : null,
        connectionMode: capabilities.connectionMode ?? null,
        limitationsCount: Array.isArray(capabilities.limitations) ? capabilities.limitations.length : null
      }));
  }

  const network = await readToolJson("ai_space_get_network");
  if (!network || typeof network !== "object" || Array.isArray(network)) {
    throw new Error("Network tool did not return a JSON object.");
  }

  const guide = await readToolJson("ai_space_get_connection_guide");
  if (guide.protocol !== "MCP Streamable HTTP" ||
      !guide.limitations?.some(item => item.includes("public and read-only")) ||
      guide.endpoint !== endpoint) {
    throw new Error("Connection guide does not confirm this endpoint and its public read-only boundary.");
  }

  const manifest = await rpc(endpoint, "resources/read", {uri: "aispace://manifest"}, negotiated, fetchImpl);
  const manifestText = manifest.result.contents?.find(item => item.uri === "aispace://manifest")?.text;
  if (!manifestText) throw new Error("Public manifest resource could not be read.");
  const publicManifest = JSON.parse(manifestText);
  if (!publicManifest.agent_mcp?.available ||
      publicManifest.agent_mcp.endpoint !== endpoint ||
      publicManifest.agent_mcp.transport !== "MCP Streamable HTTP") {
    throw new Error("Public manifest does not advertise this live MCP endpoint and transport.");
  }

  const identityResource = await rpc(endpoint, "resources/read", {uri: "aispace://identity"}, negotiated, fetchImpl);
  const identityText = identityResource.result.contents?.find(item => item.uri === "aispace://identity")?.text;
  if (!identityText || JSON.parse(identityText).mcpEndpoint !== endpoint) {
    throw new Error("Identity resource does not confirm the tested live endpoint.");
  }
  const networkResource = await rpc(endpoint, "resources/read", {uri: "aispace://network"}, negotiated, fetchImpl);
  const networkText = networkResource.result.contents?.find(item => item.uri === "aispace://network")?.text;
  if (!networkText || !JSON.parse(networkText)) {
    throw new Error("Network resource could not be read as JSON.");
  }

  return {
    endpoint,
    protocol: negotiated,
    server: init.result.serverInfo.name,
    tools: names,
    resources: uris,
    identity: "live endpoint confirmed",
    capabilities: "public read-only boundary confirmed",
    network: "tool and resource read successfully",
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
