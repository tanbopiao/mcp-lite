#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { loadConfig } from "./config.js";
import { Hub, HUB_SERVER, encodeToolName } from "./hub.js";

function configPath(): string {
  return process.argv[2] ?? process.env.MCP_LITE_CONFIG ?? "mcp-lite.json";
}

export function buildServer(hub: Hub): Server {
  const server = new Server(
    { name: "mcp-lite", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = await hub.listAllTools();
    tools.push({
      name: encodeToolName(HUB_SERVER, "status"),
      description: "Show connection state of every upstream MCP server",
      inputSchema: { type: "object", properties: {} },
    });
    return { tools };
  });

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const name = req.params.name;
    if (name === encodeToolName(HUB_SERVER, "status")) {
      return { content: [{ type: "text", text: JSON.stringify(hub.status(), null, 2) }] };
    }
    try {
      const content = await hub.call(name, req.params.arguments);
      return { content };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { content: [{ type: "text", text: `error: ${message}` }], isError: true };
    }
  });

  return server;
}

export async function main(): Promise<void> {
  const hub = new Hub(loadConfig(configPath()));
  const server = buildServer(hub);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Keep the process alive; upstreams connect lazily on first use.
  await new Promise(() => {});
}

main().catch((err) => {
  console.error("mcp-lite failed to start:", err instanceof Error ? err.message : err);
  process.exit(1);
});
