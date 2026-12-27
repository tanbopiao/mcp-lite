import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { UpstreamConfig } from "./config.js";

export type UpstreamState = "disconnected" | "connecting" | "connected";

export interface ToolInfo {
  name: string;
  description?: string;
  inputSchema: unknown;
}

/** One upstream MCP server (stdio or http/sse) with lazy connect and one-shot reconnect. */
export class Upstream {
  readonly name: string;
  readonly config: UpstreamConfig;
  state: UpstreamState = "disconnected";
  private client: Client | null = null;
  private transport: Transport | null = null;

  constructor(name: string, config: UpstreamConfig) {
    this.name = name;
    this.config = config;
  }

  isConnected(): boolean {
    return this.state === "connected" && this.client !== null;
  }

  async connect(): Promise<void> {
    if (this.isConnected()) return;
    await this.reconnect();
  }

  /** Tear down any stale session and connect from scratch. */
  async reconnect(): Promise<void> {
    await this.close();
    this.state = "connecting";
    const client = new Client({ name: "mcp-lite", version: "0.1.0" });
    const transport = this.makeTransport();
    await client.connect(transport);
    this.client = client;
    this.transport = transport;
    this.state = "connected";
  }

  async listTools(): Promise<ToolInfo[]> {
    const res = await this.client!.listTools();
    return res.tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    }));
  }

  async callTool(tool: string, args: Record<string, unknown> | undefined): Promise<unknown> {
    const res = await this.client!.callTool({ name: tool, arguments: args ?? {} });
    return res.content;
  }

  async close(): Promise<void> {
    const { client, transport } = this;
    this.client = null;
    this.transport = null;
    this.state = "disconnected";
    if (client) {
      try {
        await client.close();
      } catch {
        /* already gone */
      }
    }
    if (transport) {
      try {
        await transport.close();
      } catch {
        /* already gone */
      }
    }
  }

  private makeTransport(): Transport {
    const cfg = this.config;
    if ("command" in cfg) {
      return new StdioClientTransport({
        command: cfg.command,
        args: cfg.args ?? [],
        env: cfg.env ? { ...process.env, ...cfg.env } as Record<string, string> : undefined,
      });
    }
    const url = new URL(cfg.url);
    const opts = cfg.headers && Object.keys(cfg.headers).length > 0
      ? { requestInit: { headers: cfg.headers } }
      : undefined;
    // Streamable HTTP first; SSE is handled by the SDK's fallback in newer
    // versions, but wire it explicitly for servers that only speak SSE.
    return new StreamableHTTPClientTransport(url, opts);
  }
}

export function makeSseTransport(url: URL, opts?: { requestInit?: { headers: Record<string, string> } }): Transport {
  return new SSEClientTransport(url, opts);
}

/** Heuristic: does this error look like a broken connection rather than a tool-level failure? */
export function isTransportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /ECONNREFUSED|ECONNRESET|EPIPE|fetch failed|socket|closed|terminated|disconnect|not connected|aborted/i.test(msg);
}
