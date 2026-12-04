# Local HTML Preview Rule

- Whenever you generate, update, or deliver a local `.html` page that the user is expected to view, inspect, or interact with (such as evaluation reports, interactive dashboards, media/audio comparison pages, charts, or static web demos), call the `preview_html` tool (from the `local-html-preview` plugin) with the absolute path to that `.html` file so it renders directly in the Antigravity side pane instead of opening raw HTML source.
- Whenever the user asks to preview, render, or open any local `.html` file (or a directory containing `index.html`) in the side pane, call `preview_html` with its path.
- If the target HTML references assets in a parent directory (e.g., `../shared/...`), pass `rootDir` pointing to the shared ancestor directory.
- Keep a clickable `file://` link to the HTML file in your text reply as well so the user can inspect the source when needed.
