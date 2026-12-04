# Local HTML Preview for Google Antigravity

[English](./README.md) | [简体中文](./README.zh-CN.md)

Render and interact with **any local `.html` file and its relative assets** (CSS, JS, images, JSON, and Range-seekable WAV/FLAC/MP4 media) directly inside the **Google Antigravity** side pane.

![Local HTML Preview Demo](./assets/demo.gif)

---

## Why?

In Google Antigravity Desktop:
- Clicking a workspace `file:///.../index.html` link opens **raw HTML source code** in the editor rather than rendering the page.
- Built-in **HTML Artifacts** run inside an isolated sandboxed iframe (`default-src 'none'`), so multi-file HTML bundles with relative assets (`./style.css`, `./data.json`, `assets/*.wav`) cannot load without Base64-inlining everything.

**`local-html-preview`** bridges that gap as a lightweight, zero-config **Antigravity Plugin** powered by **MCP Apps (SEP-1865)**:
1. **Automatic Agent Rendering**: Ships with an Antigravity rule & skill so whenever your agent generates an HTML report, visualization, or media comparison page, it calls `preview_html` and pops the rendered view straight into the right-hand side pane.
2. **Open Any HTML Anytime**: Launch **HTML Preview** from the side pane `+` menu or left sidebar, paste any local path (`/path/to/page.html`, `~/...`, `file://...`, or a directory containing `index.html`), pick from recent history, or browse folders visually.
3. **Relative Assets & Media Scrubbing Out of the Box**: Runs an on-demand loopback (`127.0.0.1`) static file server with **HTTP `206 Partial Content` Range** support — large WAV/FLAC/MP4 files seek instantly without rewriting your HTML.
4. **Native Antigravity Toolbar**:
   - `☰ Files` — Recent history + local folder browser
   - `↻` — Instant cache-busting reload
   - `↑` — Widen asset root to parent directory (when a page references `../shared/...`)
   - `</>` — Jump straight to the HTML source tab in Antigravity's editor
   - `↗` — Pop out into your system browser

---

## Quick Install (10 Seconds)

**Prerequisites**: Node.js `>= 20` installed (works out of the box with Homebrew, nvm, Volta, fnm, mise, asdf, or system `node` — even when macOS GUI apps have a minimal `PATH`).

### Option 1: Clone directly into Antigravity's global plugins folder (Zero Build)

Prebuilt single-file bundles (`dist/server.mjs` and `dist/app.html`) are included in the repository, so no `npm install` is needed:

```bash
git clone https://github.com/RickyL-2000/local-html-preview.git \
  ~/.gemini/config/plugins/local-html-preview
```

Antigravity discovers new plugins in `~/.gemini/config/plugins/` automatically — **no restart required**.

### Option 2: Install via Antigravity CLI (`agy`)

```bash
git clone https://github.com/RickyL-2000/local-html-preview.git
agy plugin install ./local-html-preview
```

> **Windows Note**: If `bash` is not on your Windows `PATH`, edit `mcp_config.json` to invoke `"command": "node"` with `"args": ["${PLUGIN_ROOT}/dist/server.mjs", "--data-dir", "${PLUGIN_DATA}"]`.

---

## Try It Right Away

1. Click **`+`** at the top of the Antigravity right-hand side pane → select **HTML Preview**; *or*
2. Ask the agent in chat:
   > *"Preview `~/.gemini/config/plugins/local-html-preview/demo/index.html` in the side pane"*

You will see the interactive benchmark + synced A/B WAV audio comparison demo rendered live in the side pane.

---

## Security Model

Because `local-html-preview` serves local files to an embedded iframe, it enforces strict local isolation by default:

- **Loopback-only binding**: Listens strictly on `127.0.0.1` (never `0.0.0.0`).
- **Per-process cryptographic token**: Every preview URL requires a 192-bit random secret token (`/m/<token>/<mountId>/...`) generated fresh on startup.
- **DNS rebinding protection**: Rejects any HTTP request whose `Host` header does not match `127.0.0.1:<port>` or `localhost:<port>`.
- **On-demand directory scoping & traversal guard**: Only directories of explicitly opened HTML files are mounted; `..` path traversal and directory listings are blocked.
- **Sensitive path denylist**: Refuses to mount or follow symlinks into `~/.ssh`, `~/.gnupg`, `~/.aws`, `~/.kube`, `~/.netrc`, `~/.npmrc`, macOS Keychains, `/etc`, or Windows `System32`.
- **Optional `--allow-root` lockdown**: Restrict previewing/browsing strictly to specific directories via `--allow-root /path/to/workspace` (or `LOCAL_HTML_PREVIEW_ALLOW_ROOTS=/dir1:/dir2`).

---

## Using with Other MCP Apps (SEP-1865) Clients

While designed first for Google Antigravity, the underlying server implements the standard **MCP Apps (`io.modelcontextprotocol/ui` / SEP-1865)** specification and can be added to any SEP-1865-compatible host:

```json
{
  "mcpServers": {
    "local-html-preview": {
      "command": "node",
      "args": ["/path/to/local-html-preview/dist/server.mjs"]
    }
  }
}
```

---

## Development & Building from Source

```bash
npm install
npm run demo:audio   # Regenerate synthesized WAV files in demo/assets/
npm run build        # Bundle src/ -> dist/server.mjs & dist/app.html
npm test             # Run 11 end-to-end MCP + HTTP Range + security checks
```

## License

[MIT](./LICENSE) (see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for bundled MIT dependencies).
