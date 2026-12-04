import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
fs.mkdirSync(distDir, { recursive: true });

// 1. Bundle MCP server into a standalone executable ESM file (zero runtime node_modules needed).
const serverOut = path.join(distDir, "server.mjs");
await esbuild.build({
  entryPoints: [path.join(root, "src/server.ts")],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  outfile: serverOut,
  banner: {
    js: '#!/usr/bin/env node\nimport { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
});
fs.chmodSync(serverOut, 0o755);

// 2. Bundle MCP App client JS and inline into a single self-contained app.html.
const appResult = await esbuild.build({
  entryPoints: [path.join(root, "src/app.ts")],
  bundle: true,
  platform: "browser",
  target: "es2022",
  format: "esm",
  minify: true,
  write: false,
});

const bundledJs = appResult.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const template = fs.readFileSync(path.join(root, "src/app.template.html"), "utf8");
const finalHtml = template.replace("/*__APP_BUNDLE__*/", () => bundledJs);
fs.writeFileSync(path.join(distDir, "app.html"), finalHtml, "utf8");

console.log(
  `Built dist/server.mjs (${fs.statSync(serverOut).size} bytes) and dist/app.html (${fs.statSync(path.join(distDir, "app.html")).size} bytes)`,
);
