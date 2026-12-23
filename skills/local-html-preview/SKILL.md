---
name: local-html-preview
description: Render any local HTML file and its relative assets (CSS, JS, images, JSON, and audio/video with HTTP Range seeking) directly in the Antigravity side pane using the `preview_html` MCP App tool. Use for multi-file local HTML reports, interactive visualizations with local data/assets, media comparison bundles, or whenever the user asks to preview a local HTML file in HTML Preview.
---

# Local HTML Preview

Use the `preview_html` MCP tool from the `local-html-preview` plugin to render local `.html` files and their relative assets inside Antigravity's side pane.

## When to Use vs. Native Preview (Antigravity v2.43+)

- **Use `preview_html`** for multi-file HTML bundles that load relative CSS/JS/JSON (`fetch()`), local images, parent-directory assets (`../shared/...`), or local/remote `<audio>` / `<video>` players (HTTP `206 Partial Content` Range seeking), or when you want to push live side-pane refreshes.
- **Use native preview / Generative UI** for simple, self-contained single-file HTML widgets with no local relative assets or media streams.

## Usage

- **Render a specific HTML file**: Call `preview_html` with `path` set to the absolute path (or `~/` path or `file://` URI) of the `.html` file (or a folder containing `index.html`).
- **Serve parent-directory relative assets**: If the HTML references `../assets/...`, pass `rootDir` set to the parent directory that contains both the HTML file and those assets.
- **Open the file picker / recent list**: Call `preview_html` with `{}` (or click **HTML Preview** in the side pane `+` menu or left sidebar).

## Notes

- Save multi-file or media-backed HTML bundles in the **workspace** rather than `~/.gemini/antigravity/brain/<conv-id>/`, since Antigravity opens files in `brain/` inside its sandboxed Artifact Viewer.
- Antigravity embeds open-source Chromium (without proprietary codecs), so **RIFF PCM16 WAV / FLAC / Opus** for audio and **WebM (VP8/VP9)** for video play most reliably.
- The plugin runs a loopback-only (`127.0.0.1`) HTTP server with per-process random token authentication, `Host` header validation, and full HTTP `Range (206)` support so large WAV/FLAC/WebM/MP4 files seek cleanly.
- Inside the preview toolbar, the user can paste any local HTML path, browse local folders, reload (`↻`), widen the asset root (`↑`), jump to source (`</>`), or open the page in the system browser (`↗`).
