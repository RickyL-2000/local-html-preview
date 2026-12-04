import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverPath = path.join(root, "dist", "server.mjs");
const demoHtml = path.join(root, "demo", "index.html");
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "local-html-preview-test-"));

const proc = spawn(process.execPath, [serverPath, "--data-dir", tempDataDir], {
  stdio: ["pipe", "pipe", "pipe"],
});

proc.stderr.on("data", (d) => process.stderr.write(d));

let buf = "";
const pending = new Map();

proc.stdout.on("data", (chunk) => {
  buf += chunk.toString("utf8");
  let idx;
  while ((idx = buf.indexOf("\n")) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  }
});

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function getWithCustomHost(urlString, hostHeader) {
  const u = new URL(urlString);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: "GET",
        headers: { Host: hostHeader },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

try {
  // 1. Handshake
  const init = await rpc("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "smoke-test", version: "1.0.0" },
  });
  assert.equal(init.serverInfo.name, "local-html-preview");
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

  // 2. Tools & UI metadata
  const toolsRes = await rpc("tools/list");
  const previewTool = toolsRes.tools.find((t) => t.name === "preview_html");
  assert.ok(previewTool, "preview_html registered");
  assert.equal(previewTool._meta?.ui?.resourceUri, "ui://local-html-preview/app.html");
  assert.equal(previewTool._meta?.["com.google.antigravity/ui"]?.entrypoints?.length, 2);

  const appOpenTool = toolsRes.tools.find((t) => t.name === "app_open_html");
  assert.deepEqual(appOpenTool._meta?.ui?.visibility, ["app"]);

  // 3. UI resource & CSP
  const resourcesRes = await rpc("resources/list");
  const appRes = resourcesRes.resources.find((r) => r.uri === "ui://local-html-preview/app.html");
  assert.ok(appRes, "app resource listed");
  assert.equal(appRes.mimeType, "text/html;profile=mcp-app");
  const origin = appRes._meta?.ui?.csp?.frameDomains?.[0];
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);

  const readRes = await rpc("resources/read", { uri: "ui://local-html-preview/app.html" });
  assert.equal(readRes.contents[0].mimeType, "text/html;profile=mcp-app");
  assert.ok(readRes.contents[0].text.includes("<!doctype html>"));

  // 4. Empty launch ({})
  const emptyCall = await rpc("tools/call", { name: "preview_html", arguments: {} });
  assert.ok(!emptyCall.isError, "empty call succeeds");

  // 5. Open demo/index.html
  const openCall = await rpc("tools/call", {
    name: "preview_html",
    arguments: { path: demoHtml },
  });
  assert.ok(!openCall.isError, "preview_html(demo/index.html) succeeds");
  const url = openCall.structuredContent.active.url;
  assert.ok(url.startsWith(origin + "/m/"));

  // 6. Serve HTML & relative CSS
  const htmlResp = await fetch(url);
  assert.equal(htmlResp.status, 200);
  assert.match(htmlResp.headers.get("content-type") || "", /text\/html/);

  const cssUrl = new URL("style.css", url).toString();
  const cssResp = await fetch(cssUrl);
  assert.equal(cssResp.status, 200);
  assert.match(cssResp.headers.get("content-type") || "", /text\/css/);

  // 7. HTTP 206 Partial Content Range request on WAV
  const wavUrl = new URL("assets/warm_chord.wav", url).toString();
  const wavResp = await fetch(wavUrl, { headers: { Range: "bytes=0-511" } });
  assert.equal(wavResp.status, 206);
  assert.equal(wavResp.headers.get("content-type"), "audio/wav");
  assert.equal(wavResp.headers.get("content-length"), "512");
  const wavBytes = new Uint8Array(await wavResp.arrayBuffer());
  assert.equal(Buffer.from(wavBytes.slice(0, 4)).toString("ascii"), "RIFF");

  // 8. Security: DNS rebinding Host header rejected
  const rebindStatus = await getWithCustomHost(url, "evil.example.com");
  assert.equal(rebindStatus, 403);

  // 9. Security: Invalid token rejected
  const badTokenUrl = url.replace(/\/m\/[a-f0-9]+\//, "/m/000000000000/");
  const badTokenResp = await fetch(badTokenUrl);
  assert.equal(badTokenResp.status, 403);

  // 10. Security: Path traversal blocked
  const parsed = new URL(url);
  const parts = parsed.pathname.split("/");
  const travUrl = `${origin}/m/${parts[2]}/${parts[3]}/..%2f..%2fpackage.json`;
  const travResp = await fetch(travUrl);
  assert.ok(travResp.status === 403 || travResp.status === 404);

  // 11. Browse folder
  const browseCall = await rpc("tools/call", {
    name: "app_browse_dir",
    arguments: { dir: root },
  });
  assert.ok(!browseCall.isError);
  assert.ok(browseCall.structuredContent.items.some((i) => i.name === "demo" && i.hasIndexHtml));

  console.log("All 11 E2E checks passed!", { origin, title: openCall.structuredContent.active.title });
} finally {
  proc.kill();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
}
