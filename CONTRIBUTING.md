# Contributing to `dsh-powertoys`

感谢关注并参与 `dsh-powertoys` 开发！本项目坚持 **零运行时依赖、零开发依赖（Zero-Dependency）** 原则，只需安装 Node.js >= 20 即可完成构建、测试与打包。

## 1. 本地开发与调试

```bash
npm run build        # 将 src/client/** 30 个 ESM 模块拓扑打包为 lib/client.js
npm run build:check  # 校验源码与 lib/client.js 字节级一致
npm test             # 运行全部 22 套自动化测试套件（无需额外测试框架）
npm run audit:host   # 针对本机已安装的 DSH 宿主跑四层真机兼容性审查（纯只读）
```

在本地 DeepSeek Harness Desktop 中实时调试时，可将本仓库目录符号链接/Junction 至 `~/.dsh/profiles/desktop/node_modules/dsh-powertoys`；客户端改动执行 `npm run build` 后刷新页面生效，Host 路由（`lib/host/*.js`）改动需重启 DSH 生效。

## 2. 必须遵守的工程红线

1. **零外部依赖**：不新增 `dependencies` / `devDependencies`，仅使用 Node 内置模块与浏览器标准 API。
2. **React Rules of Hooks (#310)**：所有 `useState` / `useEffect` / `useMemo` / `useRef` / `useCallback` 必须声明在任何条件 `return` 之前；`test/client-render.mjs` 会在每次 `npm test` 时严格校验每轮渲染的 Hook 数量与类型序列。
3. **Cordis 服务安全访问**：访问未显式声明在 `inject` 中的可选服务时，必须先调用 `ctx.get('serviceName')` 或使用可选子插件 `ctx.inject(['serviceName'], ...)`，禁止直接属性访问触发 Proxy 异常。
4. **Host 路由异常隔离与双轨鉴权**：所有 `webServer.register` 路由必须声明 `kind: 'exact'`、`auth: 'required'`、`handler(req, res, peer)`，并统一通过 `lib/host/auth.js` 的 `rejectUnauthorizedHostRequest(ctx, req, res, peer)` 鉴权（同时兼容 DSH `0.3.0+` 与 `0.2.x`，且拒绝非 owner 访客），外层包覆 `try/catch` 返回结构化 JSON。
5. **设置页布局不变式**：`插件更新` 卡片（`data-powertoys-updater="true"`）必须永远位于设置页最底部、作者徽标正上方。
