# Contributing to `dsh-powertoys`

欢迎参与 `dsh-powertoys` 开发。本项目不引入外部依赖，安装 Node.js >= 20 即可构建与测试。

## 1. 本地开发与调试

```bash
npm run build        # 从 src/client/ 打包生成 lib/client.js
npm run build:check  # 校验源码与 lib/client.js 一致
npm test             # 运行自动化测试
npm run audit:host   # 针对本机已安装的 DSH 运行兼容性检查
```

在本地 DeepSeek Harness Desktop 调试时，可将本仓库目录 Junction 链接到 `~/.dsh/profiles/desktop/node_modules/dsh-powertoys`。前端改动执行 `npm run build` 后刷新页面生效；宿主路由（`lib/host/*.js`）改动需重启 DSH 生效。

## 2. 开发约定

1. **无外部依赖**：不新增 `dependencies` / `devDependencies`，仅使用 Node 内置模块与浏览器标准 API。
2. **通过测试与构建检查**：提交前确保 `npm run build:check` 与 `npm test` 通过（包含组件 Hook 顺序校验）。
3. **Cordis 可选服务访问**：访问未在顶层 `inject` 声明的服务时，先使用 `ctx.get('serviceName')` 或可选 `ctx.inject(['serviceName'], ...)`，避免直接属性访问抛错。
4. **宿主路由鉴权与异常隔离**：所有 `webServer.register` 路由统一声明 `kind` 与 `auth: 'required'`，通过 `lib/host/auth.js` 校验权限，并在外层捕获异常返回 JSON。更多架构说明见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)。
