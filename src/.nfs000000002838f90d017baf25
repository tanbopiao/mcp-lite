import { readFileSync } from "node:fs";

export interface StdioUpstreamConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

export interface HttpUpstreamConfig {
  url: string;
  headers?: Record<string, string>;
}

export type UpstreamConfig = StdioUpstreamConfig | HttpUpstreamConfig;

export interface HubConfig {
  mcpServers: Record<string, UpstreamConfig>;
}

const NAME_RE = /^[a-zA-Z0-9_-]+$/;

/** Validate and normalize a raw config object (Claude Desktop style). */
export function normalizeConfig(raw: unknown): HubConfig {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("config must be a JSON object");
  }
  const serversRaw = (raw as Record<string, unknown>).mcpServers;
  if (serversRaw === undefined) return { mcpServers: {} };
  if (serversRaw === null || typeof serversRaw !== "object" || Array.isArray(serversRaw)) {
    throw new Error('"mcpServers" must be an object');
  }
  const mcpServers: Record<string, UpstreamConfig> = {};
  for (const [name, value] of Object.entries(serversRaw as Record<string, unknown>)) {
    if (!NAME_RE.test(name) || name.includes("__")) {
      throw new Error(`invalid server name "${name}": use letters, digits, "-" or "_" (no "__")`);
    }
    if (value === null || typeof value !== "object") {
      throw new Error(`server "${name}" must be an object`);
    }
    const v = value as Record<string, unknown>;
    if (typeof v.command === "string") {
      mcpServers[name] = {
        command: v.command,
        args: v.args === undefined ? [] : toStringList(name, "args", v.args),
        env: v.env === undefined ? {} : toStringMap(name, "env", v.env),
      };
    } else if (typeof v.url === "string") {
      mcpServers[name] = {
        url: v.url,
        headers: v.headers === undefined ? {} : toStringMap(name, "headers", v.headers),
      };
    } else {
      throw new Error(`server "${name}" needs either "command" (stdio) or "url" (http/sse)`);
    }
  }
  return { mcpServers };
}

/** Load a hub config from a JSON file path. */
export function loadConfig(path: string): HubConfig {
  return normalizeConfig(JSON.parse(readFileSync(path, "utf8")));
}

function toStringList(server: string, field: string, value: unknown): string[] {
  if (!Array.isArray(value) || value.some((x) => typeof x !== "string")) {
    throw new Error(`server "${server}": "${field}" must be an array of strings`);
  }
  return value as string[];
}

function toStringMap(server: string, field: string, value: unknown): Record<string, string> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`server "${server}": "${field}" must be an object of strings`);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v !== "string") {
      throw new Error(`server "${server}": "${field}.${k}" must be a string`);
    }
    out[k] = v;
  }
  return out;
}
