import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, loadConfig } from "../src/config.js";
import { encodeToolName, decodeToolName, Hub, NS_SEP } from "../src/hub.js";
import { isTransportError } from "../src/upstream.js";

test("normalizeConfig: stdio and http servers", () => {
  const cfg = normalizeConfig({
    mcpServers: {
      fetch: { command: "uvx", args: ["mcp-server-fetch"], env: { A: "1" } },
      api: { url: "https://example.com/mcp", headers: { Authorization: "Bearer x" } },
    },
  });
  assert.equal(Object.keys(cfg.mcpServers).length, 2);
  assert.deepEqual(cfg.mcpServers.fetch, { command: "uvx", args: ["mcp-server-fetch"], env: { A: "1" } });
  assert.equal((cfg.mcpServers.api as { url: string }).url, "https://example.com/mcp");
});

test("normalizeConfig: empty and missing mcpServers", () => {
  assert.deepEqual(normalizeConfig({}).mcpServers, {});
  assert.throws(() => normalizeConfig({ mcpServers: "no" }), /mcpServers/);
  assert.throws(() => normalizeConfig(null), /JSON object/);
});

test("normalizeConfig: rejects bad names and missing transport", () => {
  assert.throws(() => normalizeConfig({ mcpServers: { "a__b": { command: "x" } } }), /server name/);
  assert.throws(() => normalizeConfig({ mcpServers: { ok: {} } }), /command.*url/);
  assert.throws(() => normalizeConfig({ mcpServers: { ok: { command: "x", args: [1] } } }), /args/);
});

test("loadConfig: reads a JSON file", () => {
  const p = new URL("./fixtures/config.json", import.meta.url).pathname;
  const cfg = loadConfig(p);
  assert.equal(cfg.mcpServers.echo.command, "echo");
});

test("tool name namespace roundtrip", () => {
  const ns = encodeToolName("fetch", "get_text");
  assert.equal(ns, `fetch${NS_SEP}get_text`);
  assert.deepEqual(decodeToolName(ns), { server: "fetch", tool: "get_text" });
  assert.throws(() => decodeToolName("notnamespaced"), /namespaced/);
  assert.throws(() => decodeToolName(`${NS_SEP}tool`), /namespaced/);
});

function fakeUpstream(name: string, behavior: () => { failWith?: Error; result?: unknown }) {
  let reconnects = 0;
  return {
    name,
    config: { command: "noop" },
    state: "connected",
    isConnected: () => true,
    async connect() {},
    async reconnect() {
      reconnects++;
      this.state = "connected";
    },
    async callTool() {
      const b = behavior();
      if (b.failWith) throw b.failWith;
      return b.result;
    },
    get reconnectCount() {
      return reconnects;
    },
  };
}

test("Hub.call: retries once on transport error", async () => {
  const hub = new Hub({ mcpServers: {} });
  let calls = 0;
  const up = fakeUpstream("srv", () => {
    calls++;
    if (calls === 1) return { failWith: new Error("socket closed") };
    return { result: [["ok"]] };
  });
  hub.upstreams.set("srv", up as never);
  const res = await hub.call(`srv${NS_SEP}tool`, { a: 1 });
  assert.deepEqual(res, [["ok"]]);
  assert.equal(up.reconnectCount, 1);
  assert.equal(calls, 2);
});

test("Hub.call: does not retry on tool-level errors", async () => {
  const hub = new Hub({ mcpServers: {} });
  const up = fakeUpstream("srv", () => ({ failWith: new Error("invalid params: x") }));
  hub.upstreams.set("srv", up as never);
  await assert.rejects(() => hub.call(`srv${NS_SEP}tool`, {}), /invalid params/);
  assert.equal(up.reconnectCount, 0);
});

test("Hub.call: unknown server fails fast", async () => {
  const hub = new Hub({ mcpServers: {} });
  await assert.rejects(() => hub.call(`ghost${NS_SEP}tool`, {}), /unknown upstream/);
});

test("isTransportError heuristics", () => {
  assert.equal(isTransportError(new Error("fetch failed")), true);
  assert.equal(isTransportError(new Error("Connection closed")), true);
  assert.equal(isTransportError(new Error("invalid arguments")), false);
});
