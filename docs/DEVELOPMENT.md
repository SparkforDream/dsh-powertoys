# 开发文档

本文记录 `dsh-powertoys` 的内部实现口径、目录结构与本地测试方法。面向用户的功能介绍见 [README.md](../README.md)。

## 一、工作时长口径

宿主入口 `lib/index.js`（`name = 'powertoys'`）注册投影 `powertoysStats`（`stateVersion: 3`），前端在投影未下发时通过 `useChat` 折叠已加载节点作为回退。

| 字段 | 折叠规则 | 语义 |
| --- | --- | --- |
| `busyMs` | Σ `step/start` → `step/end` | 步骤总跨度 |
| `llmMs` | Σ `step/start` → 首条 `assistant/message` | 模型耗时（含重试） |
| `toolRawMs` | Σ `tool/call` → `tool/result` | 工具原始跨度 |
| `approvalMs` | Σ `approval/asked` → `approval/decided` | 等待审批耗时 |
| `askMs` | Σ `ask_user_question` 的 `tool/call` → `tool/result` | 等待回答耗时 |
| `toolMs` | `toolRawMs − approvalMs − askMs` | 工具执行耗时 |
| **`aiWorkingMs`** | **`busyMs − approvalMs − askMs`** | **主数值** |

说明：
- `dsh-tools/src/batch.ts` 中写 `tool/call` 先于审批请求，因此工具原始跨度包含审批等待。
- `ask_user_question` 整段跨度计入等待回答，不计入 `tools` 明细表。
- 跨会话 7 日统计由 `lib/host/stats-summary.js`（`GET /powertoys/stats-summary`）结合 `lib/host/zstd-sessions.js` 按 mtime 缓存异步聚合，逐文件让出事件循环以免阻塞同进程其他路由。

## 二、客户端与宿主模块要点

### 1. 模块注册与存储迁移

- `lib/client.js` 由 `scripts/build-client.mjs` 从 `src/client/**` 打包生成，在 `src/client/constants.js` 的 `MODULES` 中声明 12 个模块：`duration`、`explorer`、`find`、`exportMd`、`reload`、`alert`、`turnEnd`、`watchdog`、`snippets`、`commandPalette`、`reminders`、`remoteNotify`。
- 设置页注册于 `settings.section`（`id: 'powertoys'`），支持按模块名/关键词筛选、分类折叠、运行状态检测、配置预设与导入导出（导出默认脱敏远程推送凭据并在导入脱敏备份时保留本机已有凭据）。
- 首次加载若不存在 `dsh-powertoys:features` / `dsh-powertoys:notify`，自动从旧版 `dsh-workbench:*` 迁移；自定义音频存入 IndexedDB `dsh-powertoys-audio`（上限 4 MB），仅在已配置时按需从 `dsh-workbench-audio` 迁移。
- 多标签页使用 Web Locks 选主（`src/client/utils/tab-sync.js`）避免重复推送与重复保活，并通过 `BroadcastChannel` 同步配置变更；所有前端槽位均包覆 `ErrorBoundary`。

### 2. 工作区目录、查找与导出

- **工作区目录**：复用宿主 `open-in-app/apps` 与 `open-in-app/open`，路径取自 `projectionValues.workingDirectory` 或 `sessions.byId[id].cwd`。
- **会话内查找**：基于 CSS Custom Highlight API（不改写 DOM），默认范围 `[data-chat-flow]`。自 `v1.1.2` 起，因 DSH `0.4.0` 已原生提供跨会话全文搜索，插件移除自建跨会话搜索，保留单会话/整页查找、大纲（提问/报错/书签）以及从原生侧栏搜索打开会话后的自动高亮联动与关闭抑制。
- **导出与内容工具**：`lib/host/export-md.js` 提供 `/powertoys/export-md`（Markdown / 离线 HTML / JSON，支持轮次范围）与 `/powertoys/export-obsidian`（写入用户配置目录，自动清理文件名、防路径穿越与防覆盖）；前端提供富文本双格式复制与表格 CSV 导出。

### 3. 提醒、电源、防休眠与远程推送

- **审批提醒与音效**：`AlertRuntime` 监听 `pendingInteraction`；`src/client/audio.js` 支持内置合成音、按事件区分音色（支持 `prefers-reduced-motion`）与自定义音频。
- **本轮结束与电源动作**：`TurnEndRuntime` 监听运行中会话集合由非空归零；响铃与定时电源开关仅存内存不落盘，触发或恢复默认时复位；宿主路由 `/powertoys/shutdown` 仅支持 Windows，经 `lib/host/auth.js` 鉴权并校验参数与 `hiberfil.sys`，通过 `spawn` 参数数组调用系统命令。
- **运行中防休眠**：`lib/host/keep-awake.js` 提供 `/powertoys/keep-awake`（Windows 经 `csc.exe` 编译的 Win32 助手并回退 PowerShell，macOS 经 `caffeinate`），仅在会话运行期间由 Leader 窗口持有，结束或执行定时电源动作前释放。
- **任务栏与远程推送**：`lib/host/taskbar-badge.js` 提供 `/powertoys/badge`（Windows 桌面端任务栏圆点与进度状态）；`lib/host/remote-notify.js` 提供 `/powertoys/remote-notify`（7 通道推送与加签）。

### 4. 思考看门狗、快捷提示词与进程控制

- **思考看门狗**：`lib/host/watchdog.js` 与 `watchdog-detector.js` 被动监听流式事件与会话事件（不拦截或修改模型流），检测思考复读、正文刷屏、工具死循环、连续报错及过长会话，经 SSE（断线回落轮询）推送给前端。
- **快捷提示词与输入辅助**：`snippets.js` 弹层仅做精简展示，分组筛选与条目/分组排序统一在设置页管理（`v1.1.1+`）；支持模板变量填写、按会话隔离草稿保存与输入 Token 估算。
- **宿主鉴权与生命周期**：所有宿主路由通过 `lib/index.js` 的 `registerIsolated` 独立注册，并统一经 `lib/host/auth.js` 同时兼容 DSH `0.3.0+`（`auth: 'required'` + `owner` 校验）与 `0.2.x`（`requestRejection`）。`/powertoys/lifecycle` 执行前经 `lib/host/capabilities.js` 探测脚本宿主与 WMI 子进程链路可用性。

## 三、目录结构与构建

```text
lib/
  index.js              # Cordis 宿主入口
  client.js             # 自动生成的浏览器端单文件产物
  host/                 # 宿主路由与公共模块（auth / capabilities / export-md / keep-awake / lifecycle / remote-notify / shutdown / stats-projection / stats-summary / taskbar-badge / updater / watchdog / watchdog-detector / zstd-sessions）
src/client/             # 浏览器端 ESM 源码（components / stores / utils / modules / settings.js / index.js）
scripts/                # 构建、测试、兼容性审计与发版脚本
test/                   # 自动化测试套件
```

新增模块步骤：
1. 在 `src/client/constants.js` 的 `MODULES` 登记元信息；
2. 在 `src/client/modules/` 新增实现并加入 `scripts/build-client.mjs` 的 `MANIFEST`；
3. 在 `src/client/index.js` 与 `src/client/settings.js` 挂载槽位与设置项；
4. 运行 `npm run build && npm test`。

## 四、本地验证命令

```pwsh
# 构建与一致性检查
npm run build
npm run build:check

# 运行全量自动化测试
npm test

# 本机 DSH 兼容性检查（支持 app.asar 与 0.4.0 解包 resources/app）
npm run audit:host -- --dsh-dir="<DSH安装目录>"

# 干跑演练环境变量（不执行真实关机/重启/防休眠）
$env:DSH_POWERTOYS_NO_SHUTDOWN = "1"
$env:DSH_POWERTOYS_NO_LIFECYCLE = "1"
$env:DSH_POWERTOYS_NO_KEEP_AWAKE = "1"
```

## 五、已知内部边界

- `toolMs` 包含 `tool/call` 到 `approval/asked` 之间的调度开销；`step/end` 为原子结算事件，分窗口对账需单独扣除跨边界步骤。
- 子代理工时不计入父会话，父会话仅计入调用跨度。
- 会话内查找仅覆盖已加载到 DOM 的消息。
- 桌面端重启若通过任务栏快捷方式拉起，不同系统环境表现可能存在差异。
