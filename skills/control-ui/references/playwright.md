# Playwright 临时探针排坑要点

仅在项目或隔离环境已安装 `playwright` 且具备可用浏览器时使用；不自动安装依赖或下载浏览器。

1. **模块解析位置（常见坑）**：先运行 `node -e "console.log(require.resolve('playwright'))"` 确认包位置。Node ESM 从脚本所在目录向上解析依赖，仅 `cd` 到项目目录无法让放在 `/tmp` 的脚本解析项目 `node_modules`——把临时脚本放到能解析该依赖的目录，或用绝对路径 `import`。
2. **显式断言与超时**：设 `page.setDefaultTimeout(10000)`，对关键标题、按钮、结果文本用 `waitFor()`，参数不匹配必须抛出非零退出码，不得跳过断言。截图后按 [读回与交付](../SKILL.md#读回与交付) 视觉核对。
3. **CDP 单页消歧与安全断开**：用 `chromium.connectOverCDP(endpoint, { timeout: 10000 })` 连接已授权调试实例时，遍历所有 `browser.contexts()` × `context.pages()` 用稳定根节点选择器筛选，**必须断言 `matches.length === 1`**（0 或 >1 立即报错，绝不默认取 `pages()[0]`）。`finally` 中调用 `browser.close()` 仅断开 CDP 连接，不强杀外部启动的 Electron/浏览器进程。
