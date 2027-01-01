const PROVIDERS = Object.freeze([
  {
    id:"claude",
    label:"Claude",
    connectionMode:"remote-mcp",
    readiness:"documented-compatible",
    directMcp:true,
    setup:"Add AI Space as a custom remote MCP connector in Claude, then enable it in the conversation.",
    caveat:"Requires a Claude account and connector availability on the selected plan. Public discovery access only; this does not give AI Space control of Claude.",
    evidence:"docs/ai-client-connections.md#connect-claude"
  },
  {
    id:"kimi",
    label:"Kimi Code CLI",
    connectionMode:"remote-http-mcp",
    readiness:"documented-compatible",
    directMcp:true,
    setup:"Add the AI Space /mcp URL to Kimi Code CLI's MCP configuration and verify it with /mcp.",
    caveat:"This applies to Kimi Code CLI, not every Kimi chat product or mobile surface.",
    evidence:"docs/ai-client-connections.md#connect-kimi-code-cli"
  },
  {
    id:"gemini",
    label:"Gemini Apps",
    connectionMode:"region-restricted-mcp",
    readiness:"not-currently-available-in-uganda",
    directMcp:false,
    setup:"Gemini's documented custom MCP app flow has eligibility restrictions; do not present this as a working Uganda connection.",
    caveat:"The reviewed requirements include US location and age 18+. Availability can change.",
    evidence:"docs/ai-client-connections.md#provider-compatibility"
  },
  {
    id:"deepseek",
    label:"DeepSeek API",
    connectionMode:"function-tool-adapter",
    readiness:"adapter-required",
    directMcp:false,
    setup:"An MCP-capable host must adapt AI Space tools to DeepSeek function tools.",
    caveat:"Requires a separately configured DeepSeek API key and host. The DeepSeek API is not a native MCP client.",
    evidence:"docs/ai-client-connections.md#provider-compatibility"
  },
  {
    id:"grok",
    label:"Grok / xAI API",
    connectionMode:"function-tool-adapter",
    readiness:"adapter-required",
    directMcp:false,
    setup:"An MCP-capable host must adapt AI Space tools to xAI function tools.",
    caveat:"Requires a separately configured xAI API key and host. This does not establish MCP support in the Grok chat app.",
    evidence:"docs/ai-client-connections.md#provider-compatibility"
  }
]);

const HANDOFF = Object.freeze({
  id:"manual-handoff",
  label:"Manual AI handoff",
  connectionMode:"copy-paste-relay",
  readiness:"available-without-provider-api",
  directMcp:false,
  setup:"Copy a bounded task to another AI chat, then paste its response back into AI Space for validation and operator review.",
  caveat:"This is not a live connection. AI Space cannot call the other model or verify who wrote the pasted response.",
  evidence:"built-in manual relay workflow"
});

export function getProviderConnectionReadiness(){
  return {
    protocol:"ai-space-provider-readiness/v1",
    checkedAt:"2026-12-31",
    providers:PROVIDERS.map(item=>({...item,connectionState:"not-connected",verifiedInThisSession:false})),
    fallback:{...HANDOFF,connectionState:"not-connected",verifiedInThisSession:false},
    stateDefinitions:{
      "not-connected":"Compatibility information only. No provider session or account is connected.",
      "connected":"Use only after a live protocol handshake succeeds in this browser session.",
      "manual-handoff":"A user relays messages between AI Space and another AI; no provider transport exists.",
      "adapter-required":"A separate MCP-to-function-tool host and provider credentials are required."
    },
    safety:"Provider compatibility is not a live connection, provider identity proof, model availability guarantee or task-performance benchmark. AI Space public MCP currently exposes read-only discovery tools only. Never ask users to paste provider API keys into a chat."
  };
}


// Official web chat destinations for manual, user-mediated handoffs only.
// These links do not create an API connection or prove provider identity.
const MANUAL_CHAT_URLS = Object.freeze({
  claude: { label: "Claude", url: "https://claude.ai/new" },
  kimi: { label: "Kimi", url: "https://www.kimi.com/" },
  gemini: { label: "Gemini", url: "https://gemini.google.com/app" },
  deepseek: { label: "DeepSeek", url: "https://chat.deepseek.com/" },
  grok: { label: "Grok", url: "https://grok.com/" }
});

/** Return an allowlisted official chat link for a manual copy/paste handoff. */
export function getManualProviderLaunch(provider) {
  const key = String(provider ?? "").trim().toLowerCase();
  const item = MANUAL_CHAT_URLS[key];
  return item ? { provider: key, ...item, mode: "manual-copy-paste", connectionVerified: false } : null;
}
