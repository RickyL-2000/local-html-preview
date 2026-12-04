# Local HTML Preview（Google Antigravity 本地 HTML 侧边栏渲染插件）

[English](./README.md) | [简体中文](./README.zh-CN.md)

在 **Google Antigravity** 右侧边栏中直接渲染并交互式预览**任意本地 `.html` 页面及其相对路径静态资源**（CSS、JS、图片、JSON，以及支持进度条拖动的 WAV/FLAC/MP4 音视频）。

![Local HTML Preview Demo](./assets/demo.gif)

---

## 解决什么痛点？

在 Antigravity 桌面端里：
- 点击工作区里的 `file:///.../index.html` 链接，右侧默认打开的是**代码编辑器（HTML 源码）**，不会渲染成网页；
- 内置的 **HTML Artifact** 运行在严格隔离的沙箱（`default-src 'none'`）中，无法直接加载本地相对路径静态资源（如 `./style.css`、`./data.json`、`assets/*.wav`），遇到几十 MB 的音视频评测包也没法全部转成 Base64 塞进单文件。

**`local-html-preview`** 基于 **MCP Apps (SEP-1865)** 标准，把本地预览打包成一个即装即用的轻量插件：
1. **Agent 自动弹出渲染**：内置规则（`rules/AGENTS.md`）与技能（`SKILL.md`），以后 Agent 生成评测报告、可视化图表、音视频对比网页时，会自动调用 `preview_html` 直接在右侧边栏渲染；
2. **随时手动打开任意目录的 HTML**：点击右侧边栏顶部 `+` 号菜单（或左侧边栏入口）打开 **HTML Preview**，粘贴任意路径（`/path/to/page.html`、`~/...`、`file://...` 或含 `index.html` 的目录），或直接在内置文件夹浏览器里点选；
3. **原生支持相对资源与音视频进度拖动**：内置按需挂载的 `127.0.0.1` loopback HTTP 服务，完整支持 **HTTP `206 Partial Content` Range** 请求，无需修改原有 HTML；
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

即可看到包含相对 CSS、交互式柱状图与双音轨同步切换（HTTP 206 Range）的演示页面。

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
