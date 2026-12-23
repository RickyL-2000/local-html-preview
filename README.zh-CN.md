# Local HTML Preview（Google Antigravity 本地 HTML 侧边栏渲染插件）

[English](./README.md) | [简体中文](./README.zh-CN.md)

在 **Google Antigravity** 右侧边栏中直接渲染并交互式预览**任意本地 `.html` 页面及其相对路径静态资源**（CSS、JS、图片、JSON，以及支持进度条拖动的 WAV/FLAC/WebM/MP4 音视频）。

![Antigravity v2.43 原生预览与 Local HTML Preview 插件实测对比](./assets/comparison-v2.43.png)

---

## 为什么做这个插件？（背景 & Antigravity v2.43+ 更新说明）

`local-html-preview` 最初诞生于 Google Antigravity 尚未支持工作区 `.html` 预览之前——当时点击任何本地 `file:///.../index.html` 链接默认只打开源码，而内置 HTML Artifact 又运行在严格的 `default-src 'none'` 沙箱中。

在 **Antigravity v2.43.0（2026 年 12 月）** 中，官方终于为**单文件自包含 `.html` / `.svg`** 加入了原生 **Preview / Raw** 切换，轻量单页直接用原生已经非常方便。但出于安全隔离，原生预览运行在无本地 HTTP 基地址、无流式寻址的离线沙箱里，**本地多文件 HTML 报告依然会失效**——相对路径 CSS、JS、`fetch('./data.json')`、本地图片、`../shared/` 跨目录资源以及 `<audio>` / `<video>` 音视频都无法加载。

| 能力 / 场景 | Antigravity v2.43+ 原生预览 | `local-html-preview` 插件 |
| :--- | :---: | :---: |
| 单文件自包含 HTML / SVG | ✅ 推荐直接用原生 | ✅ 支持 |
| 相对路径 `./style.css`、`./app.js`、`fetch('./data.json')` | ❌ 离线沙箱拦截 | ✅ 真实 `127.0.0.1` 回环 HTTP 服务 |
| 本地图片与跨目录共享资源（`../shared/...`） | ❌ 拦截 | ✅ 支持（`rootDir` / 工具栏 `↑` 一键扩大） |
| 本地 WAV / FLAC / WebM / MP4 音视频与进度拖动 | ❌ `MEDIA_ERR 4` / 无 Range 流 | ✅ 完整 HTTP `206 Partial Content` Range |
| Agent 主动推送侧边栏刷新 & 任意目录浏览 | ❌ 需手动点击工作区文件 | ✅ `preview_html` 工具 + `☰ Files` + `↗` 系统浏览器 |

**`local-html-preview`** 基于 **MCP Apps (SEP-1865)** 标准，精准补齐原生离线沙箱的边界：

1. **与原生互补的智能渲染**：内置规则（`rules/AGENTS.md`）与技能（`SKILL.md`），当 Agent 生成含本地相对资源或音视频对比的多文件报告时，自动调用 `preview_html` 在右侧边栏渲染；纯单文件小页面则交给原生预览，不抢焦点；
2. **随时手动打开任意目录的 HTML**：点击右侧边栏顶部 `+` 号菜单（或左侧边栏入口）打开 **HTML Preview**，粘贴任意路径（`/path/to/page.html`、`~/...`、`file://...` 或含 `index.html` 的目录），或直接在内置文件夹浏览器里点选；
3. **原生支持相对资源与音视频进度拖动**：内置按需挂载的 `127.0.0.1` loopback HTTP 服务，完整支持 **HTTP `206 Partial Content` Range** 请求，无需修改原有 HTML 或把几十 MB 媒体塞进 Base64；
4. **贴合 Antigravity 的紧凑工具栏**：
   - `☰ Files`：最近打开历史 + 本地目录浏览
   - `↻`：无缓存强制刷新
   - `↑`：一键将静态资源根目录扩大到上一级（方便处理 `../shared/...` 引用）
   - `</>`：一键在侧边栏切回 HTML 源码视图
   - `↗`：一键在系统默认浏览器（Chrome / Safari）中打开

---

## 10 秒快速安装

**前置要求**：已安装 Node.js `>= 20`（内置启动脚本自动兼容 Homebrew、nvm、Volta、fnm、mise、asdf 等常见路径，不会因 macOS 桌面应用缺失终端 `PATH` 报错）。

### 方式一：直接克隆到 Antigravity 全局插件目录（免构建）

仓库已包含打包好的单文件产物（`dist/server.mjs` 与 `dist/app.html`），无需 `npm install`：

```bash
git clone https://github.com/RickyL-2000/local-html-preview.git \
  ~/.gemini/config/plugins/local-html-preview
```

Antigravity 会自动发现并启用新插件，**无需重启**。

### 方式二：通过 `agy` CLI 安装

```bash
git clone https://github.com/RickyL-2000/local-html-preview.git
agy plugin install ./local-html-preview
```

---

## 立即体验自带 Demo

1. 点击右侧边栏顶部的 **`+`** 号 → 选择 **HTML Preview**；或
2. 直接在对话里对 Agent 说：
   > 「帮我在侧边栏预览 `~/.gemini/config/plugins/local-html-preview/demo/index.html`」

即可看到包含相对 CSS、交互式柱状图与双音轨同步切换（HTTP 206 Range）的演示页面：

![Local HTML Preview Demo](./assets/demo.gif)

### 实用避坑提示

- **多文件 / 音视频页面请放在工作区**：不要放到 `~/.gemini/antigravity/brain/<conv-id>/`，该目录会被 Antigravity 原生 Artifact 沙箱优先接管导致音视频无法加载。
- **推荐媒体编码格式**：Antigravity 内置开源 Chromium（不含专有解码器），本地音频推荐 **RIFF PCM16 WAV / FLAC / Opus**，视频推荐 **WebM (VP8/VP9)** 最稳。

---

## 安全机制

- **仅监听本机回环**：严格绑定 `127.0.0.1`，不向局域网暴露端口；
- **进程级随机密钥鉴权**：URL 携带每次启动随机生成的 192-bit token（`/m/<token>/<mountId>/...`）；
- **防 DNS Rebinding**：严格校验 HTTP `Host` 头，拒绝非 `127.0.0.1:<port>` / `localhost:<port>` 请求；
- **按需目录隔离与防穿越**：仅挂载被显式打开的 HTML 所在目录，拦截 `..` 路径穿越与目录列举；
- **敏感目录黑名单**：拒绝访问或通过软链接跳转到 `~/.ssh`、`~/.gnupg`、`~/.aws`、`~/.kube`、`~/.netrc`、钥匙串、`/etc` 等敏感目录；
- **可选根目录锁定**：支持传入 `--allow-root <dir>`（或环境变量 `LOCAL_HTML_PREVIEW_ALLOW_ROOTS`）将可访问范围限制在指定目录内。

---

## 本地二次开发与测试

```bash
npm install
npm run demo:audio   # 重新生成 demo/assets/ 下的合成测试音频
npm run build        # 打包生成 dist/server.mjs 与 dist/app.html
npm test             # 运行 11 项端到端测试（MCP 协议 + Range 请求 + 安全拦截）
```

## 开源协议

[MIT](./LICENSE)（打包依赖声明见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)）。
