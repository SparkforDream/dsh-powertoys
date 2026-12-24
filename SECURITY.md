# Security Policy

## 本地优先与最小权限原则

`dsh-powertoys` 是一款纯本地运行的 DeepSeek Harness 效率插件：

1. **宿主路由鉴权**：所有注册在 DSH WebServer 上的 15 条路由（`/powertoys/shutdown`、`/powertoys/lifecycle`、`/powertoys/diagnostics`、`/powertoys/keep-awake`、`/powertoys/export-md`、`/powertoys/export-obsidian`、`/powertoys/watchdog/*`、`/powertoys/update`、`/powertoys/badge`、`/powertoys/search`、`/powertoys/remote-notify`、`/powertoys/stats-summary`）均统一经由 `lib/host/auth.js` 执行双轨鉴权：在 DSH `0.3.0+` 声明 `auth: 'required'` 并校验 `peer.principal.kind === 'owner'`（非 owner 一律 403），在 DSH `0.2.x` 回退校验 `connection.requestRejection(req)`，拒绝未经授权的跨站或匿名请求；其中 `/powertoys/export-obsidian` 仅允许写入用户显式配置的绝对目录，并对文件名做非法字符清洗、路径穿越拦截与防同名覆盖递增处理。
2. **零后台遥测**：除用户主动点击「检查更新」、主动触发「跨通道手机远程推送」外，本插件不发起任何外部网络请求。
3. **凭据脱敏保护**：
   - 跨会话搜索摘录在 Host 侧吐出前自动脱敏常见 API Key / Token / Bearer 字符串；
   - `Schema v2` 配置备份导出默认自动剥离所有远程推送 Webhook URL、Token 与 Secret（`secretsRedacted: true`），避免分享预设 JSON 时意外泄密。
4. **漏洞反馈**：如发现潜在安全风险，请通过 GitHub Security Advisory 或仓库 Issues 联系维护者。
