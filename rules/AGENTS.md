# Local HTML Preview Rule

- Whenever you generate, update, or deliver a **multi-file or media-backed local `.html` page** that the user is expected to view, inspect, or interact with — such as evaluation reports referencing relative CSS/JS/JSON (`fetch()`), local images, `../` shared assets, or local/remote audio/video comparison pages — save it inside the **workspace** (not `~/.gemini/antigravity/brain/<conv-id>/`, which opens in the sandboxed Artifact Viewer) and call the `preview_html` tool (from the `local-html-preview` plugin) with its absolute path so it renders in the Antigravity side pane with full relative asset and HTTP Range support.
- For **simple, self-contained single-file HTML** pages with no relative local assets or media streams, Antigravity v2.43+ native HTML preview or Generative UI is sufficient; only call `preview_html` if the user explicitly asks for HTML Preview or needs agent-pushed side-pane refreshes.
- Whenever the user asks to preview, render, or open any local `.html` file (or a directory containing `index.html`) in the side pane, call `preview_html` with its path.
- If the target HTML references assets in a parent directory (e.g., `../shared/...`), pass `rootDir` pointing to the shared ancestor directory.
- Keep a clickable `file://` link to the HTML file in your text reply as well so the user can inspect the source or native viewer when needed.
