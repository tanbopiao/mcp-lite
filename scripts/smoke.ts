// End-to-end smoke test: hub aggregates a real stdio upstream and proxies a call.
import { spawn } from "node:child_process";

const hub = spawn(process.execPath, ["--import", "tsx", "src/index.ts", "test/fixtures/smoke.json"], {
  cwd: new URL("..", import.meta.url).pathname,
  stdio: ["pipe", "pipe", "pipe"],
});

let out = "";
hub.stdout.on("data", (d) => (out += d));
hub.stderr.on("data", (d) => process.stderr.write(d));

const send = (msg: unknown) => hub.stdin.write(JSON.stringify(msg) + "\n");

send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "smoke", version: "0" } } });
send({ jsonrpc: "2.0", method: "notifications/initialized" });
send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "up__hello", arguments: {} } });
send({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "hub__status", arguments: {} } });

const deadline = Date.now() + 15000;
while (Date.now() < deadline) {
  const okList = out.includes('"name":"up__hello"');
  const okCall = out.includes("hi from upstream");
  // hub__status returns pretty JSON embedded (and escaped) inside the JSON-RPC response
  const okStatus = out.includes('\\"state\\"');
  if (okList && okCall && okStatus) {
    console.log("SMOKE OK: tools/list, proxied call and hub__status all verified");
    hub.kill();
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 200));
}
console.error("SMOKE FAIL — output was:\n" + out);
hub.kill();
process.exit(1);
