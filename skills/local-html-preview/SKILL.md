---
name: local-html-preview
description: Render any local HTML file and its relative assets (CSS, JS, images, and audio/video with HTTP Range seeking) directly in the Antigravity side pane using the `preview_html` MCP App tool. Use whenever generating or previewing a local HTML report, interactive visualization, media comparison bundle, or static web prototype.
---

# Local HTML Preview

Use the `preview_html` MCP tool from the `local-html-preview` plugin to render any local `.html` file inside Antigravity's side pane.

## Usage

- **Render a specific HTML file**: Call `preview_html` with `path` set to the absolute path (or `~/` path or `file://` URI) of the `.html` file (or a folder containing `index.html`).
- **Serve parent-directory relative assets**: If the HTML references `../assets/...`, pass `rootDir` set to the parent directory that contains both the HTML file and those assets.
- **Open the file picker / recent list**: Call `preview_html` with `{}` (or click **HTML Preview** in the side pane `+` menu or left sidebar).

## Notes

- The plugin runs a loopback-only (`127.0.0.1`) HTTP server with per-process random token authentication, `Host` header validation, and full HTTP `Range (206)` support so large WAV/FLAC/MP4 files seek cleanly.
- Inside the preview toolbar, the user can paste any local HTML path, browse local folders, reload (`↻`), widen the asset root (`↑`), jump to source (`</>`), or open the page in the system browser (`↗`).
