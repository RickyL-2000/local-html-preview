import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { z } from "zod";

interface HistoryEntry {
  filePath: string;
  displayPath?: string;
  rootDir: string;
  displayRootDir?: string;
  title: string;
  openedAt: number;
}

interface ActivePreview {
  filePath: string;
  displayPath?: string;
  rootDir: string;
  displayRootDir?: string;
  url: string;
  title: string;
  mtimeMs: number;
  canMountParent: boolean;
}

interface PreviewPayload {
  active?: ActivePreview | null;
  history?: HistoryEntry[];
  error?: string;
  serverOrigin?: string;
}

interface BrowseItem {
  name: string;
  path: string;
  kind: "dir" | "html";
  hasIndexHtml?: boolean;
  mtimeMs: number;
}

interface BrowsePayload {
  dir?: string;
  displayDir?: string;
  parentDir?: string | null;
  quickRoots?: Array<{ label: string; path: string }>;
  items?: BrowseItem[];
  error?: string;
}

const app = new App({ name: "Local HTML Preview", version: "1.0.0" }, {});

const pathForm = document.getElementById("path-form") as HTMLFormElement;
const pathInput = document.getElementById("path-input") as HTMLInputElement;
const btnDrawer = document.getElementById("btn-drawer") as HTMLButtonElement;
const btnReload = document.getElementById("btn-reload") as HTMLButtonElement;
const btnParentRoot = document.getElementById("btn-parent-root") as HTMLButtonElement;
const btnSource = document.getElementById("btn-source") as HTMLButtonElement;
const btnExternal = document.getElementById("btn-external") as HTMLButtonElement;
const errorBanner = document.getElementById("error-banner") as HTMLDivElement;
const errorText = document.getElementById("error-text") as HTMLSpanElement;
const errorClose = document.getElementById("error-close") as HTMLButtonElement;
const drawer = document.getElementById("drawer") as HTMLDivElement;
const tabRecent = document.getElementById("tab-recent") as HTMLButtonElement;
const tabBrowse = document.getElementById("tab-browse") as HTMLButtonElement;
const panelRecent = document.getElementById("panel-recent") as HTMLDivElement;
const panelBrowse = document.getElementById("panel-browse") as HTMLDivElement;
const recentList = document.getElementById("recent-list") as HTMLDivElement;
const btnClearHistory = document.getElementById("btn-clear-history") as HTMLButtonElement;
const browseRoots = document.getElementById("browse-roots") as HTMLDivElement;
const browsePath = document.getElementById("browse-path") as HTMLDivElement;
const browseFilter = document.getElementById("browse-filter") as HTMLInputElement;
const browseList = document.getElementById("browse-list") as HTMLDivElement;
const btnBrowseUp = document.getElementById("btn-browse-up") as HTMLButtonElement;
const emptyState = document.getElementById("empty-state") as HTMLDivElement;
const emptyRecent = document.getElementById("empty-recent") as HTMLDivElement;
const emptyOpenBrowse = document.getElementById("empty-open-browse") as HTMLButtonElement;
const previewFrame = document.getElementById("preview-frame") as HTMLIFrameElement;
const loadingOverlay = document.getElementById("loading-overlay") as HTMLDivElement;
const loadingText = document.getElementById("loading-text") as HTMLSpanElement;
const statusBar = document.getElementById("status-bar") as HTMLDivElement;
const statusRoot = document.getElementById("status-root") as HTMLSpanElement;

let active: ActivePreview | null = null;
let historyItems: HistoryEntry[] = [];
let currentBrowse: BrowsePayload | null = null;
let drawerOpen = false;
let activeTab: "recent" | "browse" = "recent";
let reloadCounter = 0;

function basenameOf(filePath: string): string {
  const parts = filePath.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || filePath;
}

function parentPathOf(dir: string): string | null {
  const isWin = /^[a-zA-Z]:[\\/]/.test(dir);
  const sep = isWin ? "\\" : "/";
  const cleaned = dir.replace(/[\\/]+$/, "");
  if (isWin && /^[a-zA-Z]:$/.test(cleaned)) return null;
  const idx = Math.max(cleaned.lastIndexOf("/"), cleaned.lastIndexOf("\\"));
  if (idx < 0) return null;
  if (idx === 0) return "/";
  const parent = cleaned.slice(0, idx);
  if (isWin && /^[a-zA-Z]:$/.test(parent)) return parent + sep;
  return parent;
}

function toFileUri(filePath: string): string {
  if (/^[a-zA-Z]:[\\/]/.test(filePath)) {
    const normalized = filePath.replace(/\\/g, "/");
    return `file:///${encodeURI(normalized)}`;
  }
  return `file://${encodeURI(filePath)}`;
}

function joinIndexHtml(dir: string): string {
  const sep = /^[a-zA-Z]:\\/.test(dir) ? "\\" : "/";
  return dir.replace(/[\\/]+$/, "") + sep + "index.html";
}

function showError(msg: string | null): void {
  if (!msg) {
    errorBanner.hidden = true;
    errorText.textContent = "";
    return;
  }
  errorText.textContent = msg;
  errorBanner.hidden = false;
}

function setLoading(loading: boolean, msg = "Loading…"): void {
  loadingText.textContent = msg;
  loadingOverlay.hidden = !loading;
}

function updateToolbarState(): void {
  const hasActive = Boolean(active);
  btnReload.disabled = !hasActive;
  btnParentRoot.disabled = !hasActive || !active?.canMountParent;
  btnSource.disabled = !hasActive;
  btnExternal.disabled = !hasActive;
  if (active) {
    pathInput.value = active.displayPath || active.filePath;
    const shownRoot = active.displayRootDir || active.rootDir;
    statusRoot.textContent = `Root: ${shownRoot}`;
    statusRoot.title = `Serving relative assets from ${shownRoot}`;
    statusRoot.hidden = false;
    statusBar.hidden = false;
  } else {
    statusRoot.hidden = true;
    statusBar.hidden = true;
  }
}

function loadIframe(url: string, bustCache = false): void {
  const target = bustCache ? `${url}${url.includes("?") ? "&" : "?"}_r=${++reloadCounter}` : url;
  emptyState.hidden = true;
  previewFrame.hidden = false;
  previewFrame.src = target;
}

function renderRecentLists(): void {
  recentList.innerHTML = "";
  emptyRecent.innerHTML = "";

  if (!historyItems.length) {
    const empty = document.createElement("div");
    empty.className = "muted-note";
    empty.textContent = "No recent HTML files yet. Paste a path above or click Browse.";
    recentList.appendChild(empty);
    btnClearHistory.hidden = true;
    return;
  }

  btnClearHistory.hidden = false;

  for (const item of historyItems) {
    const makeRow = (compact: boolean): HTMLElement => {
      const row = document.createElement("div");
      row.className = "list-row" + (active?.filePath === item.filePath ? " is-active" : "");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "list-main";
      btn.addEventListener("click", () => {
        void openLocalHtml(item.filePath, item.rootDir);
      });

      const titleEl = document.createElement("div");
      titleEl.className = "list-title";
      titleEl.textContent = item.title || basenameOf(item.filePath);

      const subEl = document.createElement("div");
      subEl.className = "list-sub";
      subEl.textContent = item.displayPath || item.filePath;

      btn.appendChild(titleEl);
      btn.appendChild(subEl);
      row.appendChild(btn);

      if (!compact) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "icon-btn subtle";
        del.title = "Remove from history";
        del.textContent = "×";
        del.addEventListener("click", (e) => {
          e.stopPropagation();
          void removeHistory(item.filePath);
        });
        row.appendChild(del);
      }

      return row;
    };

    recentList.appendChild(makeRow(false));
    emptyRecent.appendChild(makeRow(true));
  }
}

function renderBrowse(): void {
  browseRoots.innerHTML = "";
  browseList.innerHTML = "";

  if (!currentBrowse) return;

  for (const r of currentBrowse.quickRoots || []) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip" + (currentBrowse.dir === r.path ? " is-active" : "");
    chip.textContent = r.label;
    chip.addEventListener("click", () => void loadDirectory(r.path));
    browseRoots.appendChild(chip);
  }

  const shownDir = currentBrowse.displayDir || currentBrowse.dir || "";
  browsePath.textContent = shownDir;
  browsePath.title = shownDir;
  btnBrowseUp.disabled = !currentBrowse.parentDir;

  const query = browseFilter.value.trim().toLowerCase();
  const items = (currentBrowse.items || []).filter(
    (item) => !query || item.name.toLowerCase().includes(query),
  );

  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "muted-note";
    empty.textContent = query ? "No matching files or folders." : "No HTML files or subdirectories here.";
    browseList.appendChild(empty);
    return;
  }

  for (const item of items) {
    const row = document.createElement("div");
    row.className = "list-row";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "list-main browse-btn";
    const icon = document.createElement("span");
    icon.className = "item-badge " + (item.kind === "html" ? "badge-html" : "badge-dir");
    icon.textContent = item.kind === "html" ? "HTML" : "DIR";

    const name = document.createElement("span");
    name.className = "browse-name";
    name.textContent = item.name;

    btn.appendChild(icon);
    btn.appendChild(name);

    if (item.kind === "html") {
      btn.addEventListener("click", () => void openLocalHtml(item.path));
      row.appendChild(btn);
    } else {
      btn.addEventListener("click", () => void loadDirectory(item.path));
      row.appendChild(btn);
      if (item.hasIndexHtml) {
        const quickOpen = document.createElement("button");
        quickOpen.type = "button";
        quickOpen.className = "pill-btn";
        quickOpen.textContent = "Preview index.html";
        quickOpen.addEventListener("click", (e) => {
          e.stopPropagation();
          void openLocalHtml(joinIndexHtml(item.path));
        });
        row.appendChild(quickOpen);
      }
    }

    browseList.appendChild(row);
  }
}

function setDrawer(open: boolean, tab?: "recent" | "browse"): void {
  drawerOpen = open;
  if (tab) activeTab = tab;
  drawer.hidden = !drawerOpen;
  btnDrawer.setAttribute("aria-expanded", String(drawerOpen));
  tabRecent.classList.toggle("is-active", activeTab === "recent");
  tabBrowse.classList.toggle("is-active", activeTab === "browse");
  panelRecent.hidden = activeTab !== "recent";
  panelBrowse.hidden = activeTab !== "browse";

  if (drawerOpen && activeTab === "browse" && !currentBrowse) {
    const startDir = active?.rootDir;
    void loadDirectory(startDir);
  }
}

function applyPreviewPayload(payload: PreviewPayload | undefined, closeDrawerOnSuccess = false): void {
  setLoading(false);
  if (!payload) return;

  if (Array.isArray(payload.history)) {
    historyItems = payload.history;
  }

  if (payload.error) {
    showError(payload.error);
  } else {
    showError(null);
  }

  if (payload.active) {
    const prevUrl = active?.url;
    const prevMtime = active?.mtimeMs;
    active = payload.active;
    const shouldBust = prevUrl === active.url && prevMtime !== active.mtimeMs;
    loadIframe(active.url, shouldBust);
    if (closeDrawerOnSuccess) setDrawer(false);
  } else if (!active) {
    previewFrame.hidden = true;
    emptyState.hidden = false;
  }

  updateToolbarState();
  renderRecentLists();
}

async function openLocalHtml(filePath: string, rootDir?: string): Promise<void> {
  const trimmed = filePath.trim();
  if (!trimmed) return;
  showError(null);
  setLoading(true, `Opening ${basenameOf(trimmed)}…`);
  try {
    const result = await app.callServerTool({
      name: "app_open_html",
      arguments: rootDir ? { path: trimmed, rootDir } : { path: trimmed },
    });
    const payload = result.structuredContent as PreviewPayload | undefined;
    applyPreviewPayload(payload, true);
  } catch (err) {
    setLoading(false);
    showError(err instanceof Error ? err.message : String(err));
  }
}

async function loadDirectory(dir?: string): Promise<void> {
  try {
    const result = await app.callServerTool({
      name: "app_browse_dir",
      arguments: dir ? { dir } : {},
    });
    const payload = result.structuredContent as BrowsePayload | undefined;
    if (payload?.error) {
      showError(payload.error);
      return;
    }
    if (payload) {
      currentBrowse = payload;
      browseFilter.value = "";
      renderBrowse();
    }
  } catch (err) {
    showError(err instanceof Error ? err.message : String(err));
  }
}

async function removeHistory(filePath?: string, clearAll = false): Promise<void> {
  try {
    const result = await app.callServerTool({
      name: "app_remove_history",
      arguments: clearAll ? { clearAll: true } : { filePath },
    });
    const payload = result.structuredContent as { history?: HistoryEntry[] } | undefined;
    if (Array.isArray(payload?.history)) {
      historyItems = payload.history;
      renderRecentLists();
    }
  } catch (err) {
    showError(err instanceof Error ? err.message : String(err));
  }
}

function applyHostContext(ctx: ReturnType<App["getHostContext"]>): void {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  const maxHeight = ctx.containerDimensions?.maxHeight;
  if (typeof maxHeight === "number" && maxHeight > 0) {
    document.documentElement.style.height = `${Math.min(720, Math.max(420, maxHeight))}px`;
  } else {
    document.documentElement.style.height = "100%";
  }
}

// Register event handlers before connect() so initial tool input/result are never missed.
app.ontoolinput = ({ arguments: args }) => {
  const p = typeof args?.path === "string" ? args.path : "";
  if (p) {
    pathInput.value = p;
    setLoading(true, `Preparing ${basenameOf(p)}…`);
  }
};

app.ontoolresult = (result) => {
  const payload = result.structuredContent as PreviewPayload | undefined;
  applyPreviewPayload(payload, true);
};

app.onhostcontextchanged = (ctx) => {
  applyHostContext(ctx);
};

pathForm.addEventListener("submit", (e) => {
  e.preventDefault();
  void openLocalHtml(pathInput.value);
});

btnDrawer.addEventListener("click", () => {
  setDrawer(!drawerOpen);
});

tabRecent.addEventListener("click", () => setDrawer(true, "recent"));
tabBrowse.addEventListener("click", () => {
  setDrawer(true, "browse");
  void loadDirectory(currentBrowse?.dir || active?.rootDir);
});

emptyOpenBrowse.addEventListener("click", () => {
  setDrawer(true, "browse");
  void loadDirectory(active?.rootDir);
});

btnBrowseUp.addEventListener("click", () => {
  if (currentBrowse?.parentDir) {
    void loadDirectory(currentBrowse.parentDir);
  }
});

browseFilter.addEventListener("input", () => renderBrowse());

btnClearHistory.addEventListener("click", () => {
  void removeHistory(undefined, true);
});

btnReload.addEventListener("click", () => {
  if (active) loadIframe(active.url, true);
});

btnParentRoot.addEventListener("click", () => {
  if (!active) return;
  const parent = parentPathOf(active.rootDir);
  if (parent) {
    void openLocalHtml(active.filePath, parent);
  }
});

btnSource.addEventListener("click", async () => {
  if (!active) return;
  const uri = toFileUri(active.filePath);
  try {
    const res = await app.request(
      {
        method: "com.google.antigravity/toggle-aux-pane",
        params: { tabType: "fileView", uri },
      },
      z.object({ isError: z.boolean().optional() }).passthrough(),
    );
    if (res.isError) {
      showError("Opening source tabs is only available inside an Antigravity workspace conversation.");
    }
  } catch (err) {
    showError(`Unable to open source tab: ${err instanceof Error ? err.message : String(err)}`);
  }
});

btnExternal.addEventListener("click", async () => {
  if (!active) return;
  try {
    await app.openLink({ url: active.url });
  } catch (err) {
    showError(`Unable to open external browser: ${err instanceof Error ? err.message : String(err)}`);
  }
});

errorClose.addEventListener("click", () => showError(null));

updateToolbarState();

(async () => {
  try {
    await app.connect();
    applyHostContext(app.getHostContext());
  } catch (err) {
    showError(`Failed to connect to host: ${err instanceof Error ? err.message : String(err)}`);
  }
})();
