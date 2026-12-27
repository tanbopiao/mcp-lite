# mcp-lite

A lightweight MCP hub: aggregate multiple MCP servers behind a single endpoint.

`mcp-lite` does one thing well — it sits between your MCP client and several
upstream MCP servers, exposes all of their tools through one namespaced
interface, and proxies calls with a single reconnect-and-retry. Nothing else.

## Why

Existing MCP hubs grow into full platforms: web consoles, OAuth flows, smart
routing, vector search, user systems. If all you need is "many upstreams, one
endpoint", that complexity is dead weight. `mcp-lite` keeps the core and drops
the rest.

## Install

```bash
npm install -g mcp-lite
```

## Configure

Create a `mcp-lite.json` (Claude Desktop style):

```json
{
  "mcpServers": {
    "fetch": { "command": "uvx", "args": ["mcp-server-fetch"] },
    "api": { "url": "https://example.com/mcp" }
  }
}
```

- `command` — stdio upstream, spawned as a child process.
- `url` — remote upstream (Streamable HTTP).

## Run

```bash
mcp-lite mcp-lite.json        # or: MCP_LITE_CONFIG=mcp-lite.json mcp-lite
```

Point your MCP client at the hub's stdio transport. Every upstream tool becomes
`server__tool` (e.g. `fetch__get_text`). A built-in `hub__status` tool reports
each upstream's connection state.

## Design

- **Zero heavy dependencies** — only the official MCP SDK.
- **JSON config driven** — no database, no state to migrate.
- **Lazy connect** — upstreams connect on first use, not at boot.
- **One reconnect-and-retry** — a transport-level failure triggers exactly one
  reconnect and one retry; tool-level errors are passed through untouched.
- **Small by design** — a few hundred lines of TypeScript you can read in one sitting.

## License

MIT
