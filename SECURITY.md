# Security Policy

## 权限与数据边界

1. **宿主路由鉴权**：所有宿主 HTTP/SSE 路由均经由 `lib/host/auth.js` 复用 DSH 的登录与同源鉴权，仅允许当前本机拥有者（`owner`）访问。
2. **文件写入边界**：Obsidian 导出仅允许写入用户显式配置的目录，自动清理非法文件名、拦截路径穿越并避免覆盖已有文件。
3. **网络行为**：除用户手动点击「检查更新」与主动配置的远程推送通道外，不发起外部网络请求。
4. **配置脱敏**：导出配置备份 JSON 时默认移除远程推送的 Webhook URL、Token 与 Secret。

## 报告安全漏洞

如发现潜在安全漏洞，请勿在公开 Issue 中披露，请通过 [GitHub Security Advisory](https://github.com/SparkforDream/dsh-powertoys/security/advisories/new) 私密上报。
