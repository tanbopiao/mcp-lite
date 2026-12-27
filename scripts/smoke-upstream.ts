// Minimal upstream MCP server used for the end-to-end smoke test.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const server = new Server({ name: "smoke-upstream", version: "0.1.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [{ name: "hello", description: "say hi", inputSchema: { type: "object", properties: {} } }],
}));
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  if (req.params.name !== "hello") throw new Error("unknown tool");
  return { content: [{ type: "text", text: "hi from upstream" }] };
});
await server.connect(new StdioServerTransport());
await new Promise(() => {});
