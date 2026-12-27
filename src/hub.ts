import type { HubConfig } from "./config.js";
import { Upstream, isTransportError, type ToolInfo } from "./upstream.js";

export const NS_SEP = "__";
export const HUB_SERVER = "hub";

export function encodeToolName(server: string, tool: string): string {
  return `${server}${NS_SEP}${tool}`;
}

export function decodeToolName(nsTool: string): { server: string; tool: string } {
  const idx = nsTool.indexOf(NS_SEP);
  if (idx <= 0 || idx === nsTool.length - NS_SEP.length) {
    throw new Error(`tool "${nsTool}" must be namespaced as "server${NS_SEP}tool"`);
  }
  return { server: nsTool.slice(0, idx), tool: nsTool.slice(idx + NS_SEP.length) };
}

export interface UpstreamStatus {
  name: string;
  state: string;
  tools: number;
}

/** Aggregates upstreams and proxies tool calls with one reconnect-and-retry. */
export class Hub {
  readonly upstreams = new Map<string, Upstream>();

  constructor(config: HubConfig) {
    for (const [name, cfg] of Object.entries(config.mcpServers)) {
      this.upstreams.set(name, new Upstream(name, cfg));
    }
  }

  async connectAll(): Promise<void> {
    await Promise.all([...this.upstreams.values()].map((u) => u.connect()));
  }

  /** List all upstream tools, namespaced. Failed upstreams are skipped, not fatal. */
  async listAllTools(): Promise<ToolInfo[]> {
    const out: ToolInfo[] = [];
    for (const up of this.upstreams.values()) {
      try {
        await up.connect();
        const tools = await up.listTools();
        for (const t of tools) out.push({ ...t, name: encodeToolName(up.name, t.name) });
      } catch {
        up.state = "disconnected";
      }
    }
    return out;
  }

  /** Proxy a namespaced tool call; on transport failure reconnect once and retry once. */
  async call(nsTool: string, args: Record<string, unknown> | undefined): Promise<unknown> {
    const { server, tool } = decodeToolName(nsTool);
    const up = this.upstreams.get(server);
    if (!up) throw new Error(`unknown upstream server "${server}"`);
    if (!up.isConnected()) await up.connect();
    try {
      return await up.callTool(tool, args);
    } catch (err) {
      if (!isTransportError(err)) throw err;
      await up.reconnect();
      return await up.callTool(tool, args);
    }
  }

  status(): UpstreamStatus[] {
    return [...this.upstreams.values()].map((u) => ({
      name: u.name,
      state: u.state,
      tools: 0,
    }));
  }
}
