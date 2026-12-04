import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const APP_URI = "ui://local-html-preview/app.html";
const MAX_HISTORY = 30;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".xhtml": "application/xhtml+xml; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".weba": "audio/webm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".tsv": "text/tab-separated-values; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".wasm": "application/wasm",
};

interface HistoryEntry {
  filePath: string;
  displayPath?: string;
  rootDir: string;
  displayRootDir?: string;
  title: string;
  openedAt: number;
}

interface CliConfig {
  dataDir: string;
  appHtmlPath: string;
  allowedRoots: string[];
}

function expandInputPath(raw: string): string {
  let trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (trimmed.startsWith("file://")) {
    try {
      trimmed = fileURLToPath(trimmed);
    } catch {
      trimmed = decodeURIComponent(trimmed.replace(/^file:\/\//, ""));
    }
  }
  if (trimmed === "~") {
    return os.homedir();
  }
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return path.resolve(trimmed);
}

function parseArgs(argv: string[]): CliConfig {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  let dataDir = path.join(os.homedir(), ".gemini", "config", "plugin-data", "local-html-preview");
  let appHtmlPath = process.env.LOCAL_HTML_PREVIEW_APP_HTML || path.join(scriptDir, "app.html");
  const rawRoots: string[] = [];

  if (process.env.LOCAL_HTML_PREVIEW_ALLOW_ROOTS) {
    for (const part of process.env.LOCAL_HTML_PREVIEW_ALLOW_ROOTS.split(path.delimiter)) {
      if (part.trim()) rawRoots.push(part.trim());
    }
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--data-dir" && argv[i + 1]) {
      dataDir = argv[++i];
    } else if (arg.startsWith("--data-dir=")) {
      dataDir = arg.slice("--data-dir=".length);
    } else if (arg === "--app-html" && argv[i + 1]) {
      appHtmlPath = argv[++i];
    } else if (arg.startsWith("--app-html=")) {
      appHtmlPath = arg.slice("--app-html=".length);
    } else if (arg === "--allow-root" && argv[i + 1]) {
      rawRoots.push(argv[++i]);
    } else if (arg.startsWith("--allow-root=")) {
      rawRoots.push(arg.slice("--allow-root=".length));
    }
  }

  const allowedRoots: string[] = [];
  for (const r of rawRoots) {
    try {
      allowedRoots.push(fs.realpathSync(expandInputPath(r)));
    } catch {
      // Skip non-existent root entries rather than crashing startup.
    }
  }

  return { dataDir, appHtmlPath, allowedRoots };
}

const SENSITIVE_HOME_SEGMENTS = new Set([
  ".ssh",
  ".gnupg",
  ".aws",
  ".kube",
  ".netrc",
  ".npmrc",
  ".pypirc",
  ".docker",
]);

const SENSITIVE_POSIX_PREFIXES = ["/etc", "/private/etc", "/var/root", "/System"];

function normalizeForCompare(p: string): string {
  return process.platform === "win32" ? p.toLowerCase() : p;
}

function isInsideDir(candidate: string, dir: string): boolean {
  const rel = path.relative(normalizeForCompare(dir), normalizeForCompare(candidate));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function isSensitivePath(realPath: string): boolean {
  try {
    const home = fs.realpathSync(os.homedir());
    if (isInsideDir(realPath, home) && realPath !== home) {
      const rel = path.relative(home, realPath);
      const parts = rel.split(path.sep);
      const first = parts[0]?.toLowerCase() || "";
      if (SENSITIVE_HOME_SEGMENTS.has(first)) return true;
      if (
        process.platform === "darwin" &&
        parts[0] === "Library" &&
        parts[1] === "Keychains"
      ) {
        return true;
      }
    }
  } catch {
    // ignore homedir resolution failures
  }

  if (process.platform === "win32") {
    const winRoot = process.env.SystemRoot || "C:\\Windows";
    for (const sub of ["System32", "SysWOW64"]) {
      if (isInsideDir(realPath, path.join(winRoot, sub))) return true;
    }
  } else {
    for (const prefix of SENSITIVE_POSIX_PREFIXES) {
      if (isInsideDir(realPath, prefix)) return true;
    }
  }

  return false;
}

function isAllowedByRoots(realPath: string, allowedRoots: string[]): boolean {
  if (!allowedRoots.length) return true;
  return allowedRoots.some((root) => isInsideDir(realPath, root));
}

function toDisplayPath(realPath: string): string {
  try {
    const home = fs.realpathSync(os.homedir());
    if (realPath === home) return "~";
    if (isInsideDir(realPath, home)) {
      const rel = path.relative(home, realPath);
      return "~" + path.sep + rel;
    }
  } catch {
    // ignore
  }
  return realPath;
}

function guessMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || "application/octet-stream";
}

function encodeUrlSegments(relPosixPath: string): string {
  return relPosixPath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

class HistoryStore {
  private readonly filePath: string;
  private entries: HistoryEntry[] = [];

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, "history.json");
    this.load();
  }

  private load(): void {
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.entries = parsed
          .filter(
            (e): e is HistoryEntry =>
              e &&
              typeof e.filePath === "string" &&
              typeof e.rootDir === "string" &&
              typeof e.title === "string" &&
              typeof e.openedAt === "number",
          )
          .slice(0, MAX_HISTORY);
      }
    } catch {
      this.entries = [];
    }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.entries, null, 2), "utf8");
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Best-effort persistence.
    }
  }

  list(): HistoryEntry[] {
    return this.entries
      .filter((e) => {
        try {
          return fs.statSync(e.filePath).isFile();
        } catch {
          return false;
        }
      })
      .map((e) => ({
        ...e,
        displayPath: toDisplayPath(e.filePath),
        displayRootDir: toDisplayPath(e.rootDir),
      }));
  }

  record(entry: HistoryEntry): HistoryEntry[] {
    this.entries = [
      entry,
      ...this.entries.filter((e) => e.filePath !== entry.filePath),
    ].slice(0, MAX_HISTORY);
    this.save();
    return this.list();
  }

  remove(filePath: string): HistoryEntry[] {
    this.entries = this.entries.filter((e) => e.filePath !== filePath);
    this.save();
    return this.list();
  }

  clear(): HistoryEntry[] {
    this.entries = [];
    this.save();
    return [];
  }
}

class LoopbackFileServer {
  private readonly token = crypto.randomBytes(24).toString("hex");
  private readonly mounts = new Map<string, string>();
  private readonly server: http.Server;
  private readonly allowedRoots: string[];
  private port = 0;

  constructor(allowedRoots: string[]) {
    this.allowedRoots = allowedRoots;
    this.server = http.createServer((req, res) => this.handleRequest(req, res));
  }

  async start(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(0, "127.0.0.1", () => {
        const addr = this.server.address();
        if (!addr || typeof addr === "string") {
          reject(new Error("Failed to acquire loopback port"));
          return;
        }
        this.port = addr.port;
        resolve();
      });
    });
  }

  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  mountFile(rawPath: string, rawRootDir?: string): {
    filePath: string;
    displayPath: string;
    rootDir: string;
    displayRootDir: string;
    url: string;
    title: string;
    mtimeMs: number;
    canMountParent: boolean;
  } {
    let resolved = expandInputPath(rawPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Path does not exist: ${resolved}`);
    }
    const st = fs.statSync(resolved);
    if (st.isDirectory()) {
      const idx = path.join(resolved, "index.html");
      const htm = path.join(resolved, "index.htm");
      if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
        resolved = idx;
      } else if (fs.existsSync(htm) && fs.statSync(htm).isFile()) {
        resolved = htm;
      } else {
        throw new Error(`Directory does not contain index.html: ${resolved}`);
      }
    }

    const realFile = fs.realpathSync(resolved);
    if (isSensitivePath(realFile)) {
      throw new Error(`Refusing to serve sensitive path: ${realFile}`);
    }
    if (!isAllowedByRoots(realFile, this.allowedRoots)) {
      throw new Error(`Path ${realFile} is outside configured --allow-root directories`);
    }
    const fileStat = fs.statSync(realFile);
    if (!fileStat.isFile()) {
      throw new Error(`Not a regular file: ${realFile}`);
    }

    let rootDir = rawRootDir ? expandInputPath(rawRootDir) : path.dirname(realFile);
    if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
      throw new Error(`rootDir is not an existing directory: ${rootDir}`);
    }
    rootDir = fs.realpathSync(rootDir);
    if (isSensitivePath(rootDir)) {
      throw new Error(`Refusing to mount sensitive directory: ${rootDir}`);
    }
    if (!isAllowedByRoots(rootDir, this.allowedRoots)) {
      throw new Error(`rootDir ${rootDir} is outside configured --allow-root directories`);
    }
    if (!isInsideDir(realFile, rootDir)) {
      throw new Error(`File ${realFile} is outside rootDir ${rootDir}`);
    }

    const mountId = crypto.createHash("sha256").update(rootDir).digest("hex").slice(0, 12);
    this.mounts.set(mountId, rootDir);

    const relOs = path.relative(rootDir, realFile);
    const relPosix = relOs.split(path.sep).join("/");
    const url = `${this.origin}/m/${this.token}/${mountId}/${encodeUrlSegments(relPosix)}`;

    const parentDir = path.dirname(rootDir);
    const canMountParent =
      parentDir !== rootDir &&
      parentDir !== path.parse(rootDir).root &&
      !isSensitivePath(parentDir) &&
      isAllowedByRoots(parentDir, this.allowedRoots);

    const title = extractHtmlTitle(realFile) || path.basename(realFile);
    return {
      filePath: realFile,
      displayPath: toDisplayPath(realFile),
      rootDir,
      displayRootDir: toDisplayPath(rootDir),
      url,
      title,
      mtimeMs: fileStat.mtimeMs,
      canMountParent,
    };
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    // Reject non-loopback Host headers to defend against DNS rebinding attacks.
    const hostHeader = (req.headers.host || "").toLowerCase();
    if (hostHeader !== `127.0.0.1:${this.port}` && hostHeader !== `localhost:${this.port}`) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden Host");
      return;
    }

    const method = req.method || "GET";
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end("Method Not Allowed");
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url || "/", this.origin);
    } catch {
      res.writeHead(400);
      res.end("Bad Request");
      return;
    }

    if (parsedUrl.pathname === "/healthz") {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("ok");
      return;
    }

    const match = /^\/m\/([a-f0-9]+)\/([a-f0-9]+)\/(.*)$/.exec(parsedUrl.pathname);
    if (!match) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }

    const [, token, mountId, encodedRel] = match;
    if (token !== this.token) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    const rootDir = this.mounts.get(mountId);
    if (!rootDir) {
      res.writeHead(404);
      res.end("Unknown Mount");
      return;
    }

    let relDecoded: string;
    try {
      relDecoded = encodedRel
        .split("/")
        .map((seg) => decodeURIComponent(seg))
        .join(path.sep);
    } catch {
      res.writeHead(400);
      res.end("Invalid Path Encoding");
      return;
    }

    const candidate = path.resolve(rootDir, relDecoded);
    if (!isInsideDir(candidate, rootDir)) {
      res.writeHead(403);
      res.end("Path Traversal Blocked");
      return;
    }

    let realTarget: string;
    let stat: fs.Stats;
    try {
      realTarget = fs.realpathSync(candidate);
      if (isSensitivePath(realTarget) || !isAllowedByRoots(realTarget, this.allowedRoots)) {
        res.writeHead(403);
        res.end("Forbidden Path");
        return;
      }
      stat = fs.statSync(realTarget);
      if (stat.isDirectory()) {
        const idx = path.join(realTarget, "index.html");
        if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
          realTarget = fs.realpathSync(idx);
          stat = fs.statSync(realTarget);
        } else {
          res.writeHead(403);
          res.end("Directory Listing Disabled");
          return;
        }
      }
    } catch {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }

    const contentType = guessMime(realTarget);
    const totalSize = stat.size;
    const baseHeaders: Record<string, string | number> = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    };

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!rangeMatch || (!rangeMatch[1] && !rangeMatch[2])) {
        res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
        res.end();
        return;
      }
      const firstStr = rangeMatch[1];
      const lastStr = rangeMatch[2];
      let start: number;
      let end: number;

      if (firstStr === "") {
        const suffix = Number.parseInt(lastStr, 10);
        start = Math.max(0, totalSize - suffix);
        end = totalSize - 1;
      } else {
        start = Number.parseInt(firstStr, 10);
        end =
          lastStr === ""
            ? totalSize - 1
            : Math.min(totalSize - 1, Number.parseInt(lastStr, 10));
      }

      if (Number.isNaN(start) || Number.isNaN(end) || start >= totalSize || start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
        res.end();
        return;
      }

      res.writeHead(206, {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Content-Length": end - start + 1,
      });

      if (method === "HEAD") {
        res.end();
        return;
      }

      const stream = fs.createReadStream(realTarget, { start, end });
      stream.on("error", () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      ...baseHeaders,
      "Content-Length": totalSize,
    });

    if (method === "HEAD") {
      res.end();
      return;
    }

    const stream = fs.createReadStream(realTarget);
    stream.on("error", () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  }
}

function extractHtmlTitle(filePath: string): string | null {
  try {
    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(8192);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const head = buf.subarray(0, bytesRead).toString("utf8");
    const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
    if (!match) return null;
    const cleaned = match[1].replace(/\s+/g, " ").trim();
    return cleaned.slice(0, 120) || null;
  } catch {
    return null;
  }
}

interface BrowseItem {
  name: string;
  path: string;
  kind: "dir" | "html";
  hasIndexHtml?: boolean;
  mtimeMs: number;
}

function browseDirectory(
  rawDir: string | undefined,
  allowedRoots: string[],
): {
  dir: string;
  displayDir: string;
  parentDir: string | null;
  quickRoots: Array<{ label: string; path: string }>;
  items: BrowseItem[];
} {
  const home = os.homedir();
  const quickRoots: Array<{ label: string; path: string }> = [];

  if (allowedRoots.length) {
    for (const r of allowedRoots) {
      quickRoots.push({ label: path.basename(r) || r, path: r });
    }
  } else {
    quickRoots.push({ label: "Home (~)", path: home });
    for (const candidate of [
      { label: "~/Code", p: path.join(home, "Code") },
      { label: "~/Projects", p: path.join(home, "Projects") },
      { label: "~/Desktop", p: path.join(home, "Desktop") },
      { label: "~/Downloads", p: path.join(home, "Downloads") },
      { label: os.tmpdir(), p: os.tmpdir() },
    ]) {
      try {
        if (fs.existsSync(candidate.p) && fs.statSync(candidate.p).isDirectory()) {
          quickRoots.push({ label: candidate.label, path: fs.realpathSync(candidate.p) });
        }
      } catch {
        // ignore
      }
    }
  }

  let defaultDir = allowedRoots[0] || home;
  if (!allowedRoots.length) {
    for (const d of [path.join(home, "Code"), path.join(home, "Projects")]) {
      if (fs.existsSync(d) && fs.statSync(d).isDirectory()) {
        defaultDir = d;
        break;
      }
    }
  }

  let dir = rawDir ? expandInputPath(rawDir) : defaultDir;
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    dir = defaultDir;
  }
  const realDir = fs.realpathSync(dir);
  if (isSensitivePath(realDir)) {
    throw new Error(`Refusing to browse sensitive directory: ${realDir}`);
  }
  if (!isAllowedByRoots(realDir, allowedRoots)) {
    throw new Error(`Directory ${realDir} is outside configured --allow-root directories`);
  }

  const dirents = fs.readdirSync(realDir, { withFileTypes: true });
  const htmlFiles: BrowseItem[] = [];
  const dirs: BrowseItem[] = [];

  for (const d of dirents) {
    if (d.name.startsWith(".")) continue;
    if (d.name === "node_modules" || d.name === "__pycache__" || d.name === ".git") continue;
    const full = path.join(realDir, d.name);
    let st: fs.Stats;
    try {
      st = fs.statSync(full);
    } catch {
      continue;
    }

    if (st.isDirectory()) {
      let hasIndexHtml = false;
      try {
        const idx = path.join(full, "index.html");
        hasIndexHtml = fs.existsSync(idx) && fs.statSync(idx).isFile();
      } catch {
        hasIndexHtml = false;
      }
      dirs.push({
        name: d.name,
        path: full,
        kind: "dir",
        hasIndexHtml,
        mtimeMs: st.mtimeMs,
      });
    } else if (st.isFile() && /\.(html?|xhtml)$/i.test(d.name)) {
      htmlFiles.push({
        name: d.name,
        path: full,
        kind: "html",
        mtimeMs: st.mtimeMs,
      });
    }
  }

  htmlFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  dirs.sort((a, b) => {
    if (Boolean(b.hasIndexHtml) !== Boolean(a.hasIndexHtml)) {
      return Number(Boolean(b.hasIndexHtml)) - Number(Boolean(a.hasIndexHtml));
    }
    return b.mtimeMs - a.mtimeMs;
  });

  const parent = path.dirname(realDir);
  const parentDir =
    parent !== realDir && isAllowedByRoots(parent, allowedRoots) ? parent : null;

  return {
    dir: realDir,
    displayDir: toDisplayPath(realDir),
    parentDir,
    quickRoots,
    items: [...htmlFiles, ...dirs].slice(0, 200),
  };
}

async function main(): Promise<void> {
  const { dataDir, appHtmlPath, allowedRoots } = parseArgs(process.argv.slice(2));
  const history = new HistoryStore(dataDir);
  const fileServer = new LoopbackFileServer(allowedRoots);
  await fileServer.start();

  const origin = fileServer.origin;
  const resourceUiMeta = {
    prefersBorder: false,
    csp: {
      frameDomains: [origin],
      resourceDomains: [origin],
      connectDomains: [origin],
    },
  };

  const server = new McpServer({
    name: "local-html-preview",
    version: "1.0.0",
  });

  const openPayload = (rawPath?: string, rawRootDir?: string, customTitle?: string) => {
    const recent = history.list();
    if (!rawPath || !rawPath.trim()) {
      const latest = recent[0];
      if (latest) {
        try {
          const mounted = fileServer.mountFile(latest.filePath, latest.rootDir);
          return {
            active: {
              ...mounted,
              title: latest.title || mounted.title,
            },
            history: recent,
            serverOrigin: origin,
          };
        } catch {
          // Fall through to empty state.
        }
      }
      return {
        active: null,
        history: recent,
        serverOrigin: origin,
      };
    }

    const mounted = fileServer.mountFile(rawPath, rawRootDir);
    const title = customTitle?.trim() || mounted.title;
    const updatedHistory = history.record({
      filePath: mounted.filePath,
      rootDir: mounted.rootDir,
      title,
      openedAt: Date.now(),
    });
    return {
      active: {
        ...mounted,
        title,
      },
      history: updatedHistory,
      serverOrigin: origin,
    };
  };

  registerAppResource(
    server,
    "Local HTML Preview",
    APP_URI,
    {
      description: "Interactive side-pane renderer for any local HTML file and its relative assets.",
      mimeType: RESOURCE_MIME_TYPE,
      _meta: { ui: resourceUiMeta },
    },
    async () => {
      const html = fs.readFileSync(appHtmlPath, "utf8");
      return {
        contents: [
          {
            uri: APP_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
            _meta: { ui: resourceUiMeta },
          },
        ],
      };
    },
  );

  registerAppTool(
    server,
    "preview_html",
    {
      title: "HTML Preview",
      description:
        "Render any local HTML file (including relative CSS/JS/images and audio/video with HTTP Range seeking) directly in the Antigravity side pane. Call with `path` to open a specific file, or call with empty `{}` to open the panel with recent pages and a folder browser.",
      inputSchema: {
        path: z
          .string()
          .optional()
          .describe(
            "Absolute path, ~/ path, or file:// URI of the local .html/.htm file (or a directory containing index.html). Optional.",
          ),
        rootDir: z
          .string()
          .optional()
          .describe(
            "Optional root directory from which relative assets are served. Defaults to the HTML file's parent directory.",
          ),
        title: z
          .string()
          .optional()
          .describe("Optional display title shown in the preview toolbar."),
      },
      _meta: {
        ui: { resourceUri: APP_URI },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "HTML Preview" },
            { type: "global", title: "HTML Preview" },
          ],
        },
      },
    },
    async (args) => {
      try {
        const result = openPayload(args?.path, args?.rootDir, args?.title);
        const text = result.active
          ? `Opened HTML preview in side pane: ${result.active.title} (${result.active.filePath})`
          : "Opened HTML Preview panel (no active file yet). Use the toolbar path input or Browse button to open any local HTML file.";
        return {
          content: [{ type: "text", text }],
          structuredContent: result,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: `Failed to preview HTML: ${message}` }],
          structuredContent: {
            error: message,
            active: null,
            history: history.list(),
            serverOrigin: origin,
          },
        };
      }
    },
  );

  registerAppTool(
    server,
    "app_open_html",
    {
      title: "Open local HTML file (app-only)",
      description: "Mount and return the preview URL for a local HTML file.",
      inputSchema: {
        path: z.string(),
        rootDir: z.string().optional(),
        title: z.string().optional(),
      },
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ["app"],
        },
      },
    },
    async (args) => {
      try {
        const result = openPayload(args.path, args.rootDir, args.title);
        return {
          content: [{ type: "text", text: result.active?.filePath || "" }],
          structuredContent: result,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: message }],
          structuredContent: {
            error: message,
            history: history.list(),
            serverOrigin: origin,
          },
        };
      }
    },
  );

  registerAppTool(
    server,
    "app_browse_dir",
    {
      title: "Browse local directory for HTML files (app-only)",
      description: "List subdirectories and HTML files in a local folder.",
      inputSchema: {
        dir: z.string().optional(),
      },
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ["app"],
        },
      },
    },
    async (args) => {
      try {
        const listing = browseDirectory(args?.dir, allowedRoots);
        return {
          content: [{ type: "text", text: listing.dir }],
          structuredContent: listing,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: message }],
          structuredContent: { error: message },
        };
      }
    },
  );

  registerAppTool(
    server,
    "app_remove_history",
    {
      title: "Remove history entry (app-only)",
      description: "Remove a single file or clear all history.",
      inputSchema: {
        filePath: z.string().optional(),
        clearAll: z.boolean().optional(),
      },
      _meta: {
        ui: {
          resourceUri: APP_URI,
          visibility: ["app"],
        },
      },
    },
    async (args) => {
      const updated = args?.clearAll
        ? history.clear()
        : args?.filePath
          ? history.remove(args.filePath)
          : history.list();
      return {
        content: [{ type: "text", text: "ok" }],
        structuredContent: { history: updated },
      };
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[local-html-preview] Fatal error:", err);
  process.exit(1);
});
