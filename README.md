# Local HTML Preview for Google Antigravity

[English](./README.md) | [简体中文](./README.zh-CN.md)

Render and interact with **any local `.html` file and its relative assets** (CSS, JS, images, JSON, and Range-seekable WAV/FLAC/WebM/MP4 media) directly inside the **Google Antigravity** side pane.

![Antigravity v2.43 Native HTML Preview vs Local HTML Preview Plugin](./assets/comparison-v2.43.png)

---

## Why? (Origin & Antigravity v2.43+ Update)

`local-html-preview` was originally built before Google Antigravity supported previewing workspace `.html` files — back when clicking any local `file:///.../index.html` link only opened raw HTML source code, and built-in HTML Artifacts ran in a strict `default-src 'none'` sandbox.

In **Antigravity v2.43.0 (Dec 2026)**, Google added a welcome native **Preview / Raw** toggle for **self-contained single-file `.html` and `.svg`** files. For quick standalone pages, native preview is now the simplest choice. However, because the native viewer runs inside an isolated offline sandbox without a local HTTP origin or media Range streaming, **multi-file local HTML bundles still break** — relative stylesheets, `fetch('./data.json')`, local images, `../shared/` assets, and `<audio>` / `<video>` players all fail to load.

| Capability | Antigravity v2.43+ Native Preview | `local-html-preview` Plugin |
| :--- | :---: | :---: |
| Self-contained single-file HTML / SVG | ✅ Recommended | ✅ Supported |
| Relative `./style.css`, `./app.js`, `fetch('./data.json')` | ❌ Blocked in offline sandbox | ✅ Real `127.0.0.1` loopback HTTP |
| Local images & parent-dir assets (`../shared/...`) | ❌ Blocked | ✅ Supported (`rootDir` / toolbar `↑`) |
| Local WAV / FLAC / WebM / MP4 with seeking | ❌ `MEDIA_ERR 4` / no Range support | ✅ Full HTTP `206 Partial Content` Range |
| Agent-pushed side-pane updates & folder browser | ❌ Manual click only | ✅ `preview_html` tool + `☰ Files` + `↗` browser |

**`local-html-preview`** fills that gap as a lightweight, zero-config **Antigravity Plugin** powered by **MCP Apps (SEP-1865)**:

1. **Smart Agent Rendering**: Ships with an Antigravity rule & skill so whenever your agent generates a multi-file HTML report, visualization, or audio/video comparison page, it calls `preview_html` and renders it directly in the right-hand side pane (while letting simple single-file pages use native preview).
2. **Open Any HTML Anytime**: Launch **HTML Preview** from the side pane `+` menu or left sidebar, paste any local path (`/path/to/page.html`, `~/...`, `file://...`, or a directory containing `index.html`), pick from recent history, or browse folders visually.
3. **Relative Assets & Media Scrubbing Out of the Box**: Runs an on-demand loopback (`127.0.0.1`) static file server with **HTTP `206 Partial Content` Range** support — large WAV/FLAC/WebM/MP4 files seek instantly without Base64-inlining or rewriting your HTML.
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

You will see the interactive benchmark + synced A/B WAV audio comparison demo rendered live in the side pane:

![Local HTML Preview Demo](./assets/demo.gif)

### Tips & Caveats

- **Keep multi-file / media pages in your workspace**: Avoid placing media-backed HTML bundles under `~/.gemini/antigravity/brain/<conv-id>/`, as Antigravity intercepts files there with its sandboxed Artifact Viewer.
- **Preferred local media codecs**: Antigravity embeds open-source Chromium (without proprietary codecs), so **RIFF PCM16 WAV / FLAC / Opus** for audio and **WebM (VP8/VP9)** for video play most reliably.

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
