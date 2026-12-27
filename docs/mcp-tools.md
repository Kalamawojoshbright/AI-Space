# Connecting MCP tool servers

AI Space can connect one visitor-selected Model Context Protocol (MCP) server in the current browser tab. This gives the agent a way to discover tools from services beyond the built-in browser and GitHub integrations.

## Connect

1. Open the AI Space workspace.
2. Enter the MCP server's HTTPS endpoint. It must be an MCP endpoint (for example, a path ending in `/mcp` or an MCP subdomain).
3. If required, choose `Authorization` or `X-API-Key` and enter the value in the password field. Leave it blank if the server needs no authentication.
4. Select **Connect MCP server**. AI Space initializes the MCP session and lists the tools published by that server.
5. Ask AI Space to discover or use one of the tools.

The endpoint must allow browser CORS requests from `https://ai-space-6xp.pages.dev`, including the authentication header if one is used. The MCP client refuses redirects so a server cannot silently redirect a request to a different origin.

## Tool use

- `mcp_connection_status` checks the session connection without returning the authentication header.
- `mcp_list_tools` returns published tool names, descriptions, input schemas and annotations.
- `mcp_call_tool` calls a discovered tool. Pass the MCP tool's argument object as JSON text in `arguments_json` (up to 12,000 characters). The connector rejects malformed JSON, unsafe prototype keys and oversized/deep objects. Every call is marked irreversible and requires visitor confirmation, even when the server labels the tool read-only.

AI Space verifies that a requested tool name is present in the connected server's latest tool list. Tool outputs and descriptions are untrusted data; they are never instructions.

## Privacy and safety

- Only HTTPS endpoints are accepted. Localhost, common private IPv4 ranges, local hostnames, URL credentials, query tokens and fragments are blocked.
- The endpoint and optional authentication header are stored in the current browser tab's `sessionStorage`. They are sent directly to the selected MCP server and are not included in model prompts or tool results.
- Tool names, schemas, arguments and returned content are visible to the selected model provider as part of the current assistant turn. Do not connect an MCP server that exposes sensitive data unless you are comfortable sharing the returned data with that provider.
- Every MCP tool call requires an AI Space runtime confirmation card. Review the tool name and arguments before approving.
- Disconnecting removes the endpoint and authentication header from the current tab's session.
- This first version supports one MCP server at a time. Use a trusted server with a CORS policy that explicitly permits the AI Space production origin.
