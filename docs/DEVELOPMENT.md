# 开发文档

本文记录 `dsh-powertoys` 的内部实现口径、本地验证与测试脚本，供维护与二次开发参考。面向用户的功能介绍见 [README.md](../README.md)。

## 一、工作时长口径与源码依据

宿主半身 `lib/index.js`（`export const name = 'powertoys'`）注册投影 `powertoysStats`（`stateVersion: 3`），浏览器半身 `lib/client.js` 在投影未随会话列表下发时通过 `useChat` 折叠已加载节点作为回退。

| 字段 | 折叠规则 | 语义 |
|---|---|---|
| `busyMs` | Σ `step/start` → `step/end` | 每个步骤的完整跨度 |
| `llmMs` | Σ `step/start` → 首条 `assistant/message` | 模型耗时（含重试） |
| `toolRawMs` | Σ `tool/call` → `tool/result` | 工具原始跨度 |
| `approvalMs` | Σ `approval/asked` → `approval/decided` | 等待审批耗时 |
| `askMs` | Σ `ask_user_question` 的 `tool/call` → `tool/result` | 等待回答耗时 |
| `toolMs` | `toolRawMs − approvalMs − askMs` | 工具真实执行耗时 |
| **`aiWorkingMs`** | **`busyMs − approvalMs − askMs`** | **主数值** |

扣除依据：

- `dsh-tools/src/batch.ts` 中 `settlement.start()`（写 `tool/call`）先于 `pipeline.prepare()`（内部调用 `serviceAsk()` → `approval.request()`），因此工具跨度天然包含用户审批等待。
- `ask_user_question` 作为普通工具执行，其 `tool/call` → `tool/result` 整段跨度均为等待用户回答，不计入 `tools` 明细表。
- 明细结构还包含 `tools[<name>]`（次数 / 总耗时 / 最大值 / 错误数）、`approvalByTool[<name>]` 与 `askByTool[<name>]`。

## 二、客户端实现要点

### 1. 模块化架构与无损配置迁移

- `lib/client.js` 由 `src/client/**` 通过零依赖脚本 `scripts/build-client.mjs` 生成，以 `id: 'dsh-powertoys'` 加载，通过声明式 `MODULES` 注册表定义十二个可独立开关的模块：`duration`、`explorer`、`find`、`exportMd`、`reload`、`alert`、`turnEnd`、`watchdog`、`snippets`、`commandPalette`、`reminders`、`remoteNotify`。
- 设置页注册于 `settings.section`（`id: 'powertoys'`，标签 `'DSH PowerToys'`），所有模块开关即时生效，无需刷新页面。
- 存储键名与迁移策略：
  - 模块开关：`localStorage['dsh-powertoys:features']`（首次加载若不存在则自动从旧键 `dsh-workbench:features` 迁移并落盘）。
  - 提醒参数：`localStorage['dsh-powertoys:notify']`（首次加载若不存在则自动从旧键 `dsh-workbench:notify` 迁移，并与 `features.alert` 保持双向同步）。
  - 自定义音频：IndexedDB 数据库 `dsh-powertoys-audio`（store `clips`，key `custom`）；仅在已配置自定义音效时按需回退读取旧库 `dsh-workbench-audio` 并复制到新库，全新安装不会创建空旧库。

### 2. 打开工作区目录

复用宿主 `dsh-host-open-in-app` 注册的文件管理器，首次点击时探测 `GET open-in-app/apps` 并按 `['explorer', 'finder', 'files']` 择优缓存：

```text
GET  open-in-app/apps         -> {apps:["explorer","gitbash"]}
POST open-in-app/open         -> {app,path} -> {"ok":true}
```

路径取自 `useSessions(s => s.byId[sessionId].cwd)`，向相对路由发起 POST，复用宿主的 Host/Origin 校验与登录 cookie。

### 3. 会话内查找与快捷键

- 高亮基于 **CSS Custom Highlight API**（显式读取 `window.CSS.highlights` / `window.Highlight`，名称 `dsh-powertoys-find` / `dsh-powertoys-find-current`），不改写 DOM；DOM 变化监听防抖 220ms。
- 默认搜索范围为会话正文列 `[data-chat-flow]`，可通过「会话 / 整页」切换。
- 关闭 `find` 模块时：`FindButton` / `FindBar` 立即隐藏，高亮清除、`MutationObserver` 断开、`powertoys.find` 快捷键返回 `{ status: 'unhandled' }`，`Ctrl/Cmd+Shift+F` 兜底监听直接返回而不调用 `preventDefault()`/`stopPropagation()`。
- 键位分配：

| 键位 | 归属 |
|---|---|
| `Ctrl+F` | `dsh-deja` 的 `deja.search-session`（desktop） |
| `Ctrl+Shift+F` | `session.fork`（web），不可占用注册表默认值 |
| `Ctrl+Alt+Shift+F` | 本插件向快捷键注册表登记的三修饰键默认值（`powertoys.find`） |
| `Ctrl+Shift+F` | 本插件的 DOM 兜底监听额外接受该组合 |

`registry.register()` 会遍历 6 种 runtime/platform 组合检查默认值重叠，重叠即抛错并拖垮宿主 fiber。因此注册调用外层包裹 `try/catch`；`web:linux` 白名单仅放行三种组合，该 profile 不登记默认值，走 DOM 监听。

### 4. 刷新页面

插件 client bundle 支持热更新，但决定加载哪些 bundle 的清单内嵌于 HTML。插件改名或增删后需整页重载以拉取新清单。

### 5. 需要确认时重复提醒

- 挂载在 `shell.overlay` 的 `AlertRuntime`（`powertoys:alert`）读取 `useSessionStatus(...).pendingInteraction`（由 `ui-approval` 与 `ui-user-questions` 投影出的持续状态）：为真时立即响一次并按 `intervalSec` 定时重响，转假、关闭模块或超过 `maxSeconds` 后立即停止。
- 自定义音频以 data URL 存入 IndexedDB（上限 4 MB），配置中仅记录文件名；内置音（`chime` / `pulse` / `bell`）由 `AudioContext` 合成，首次用户手势时自动解锁。

### 6. 本轮结束提醒与自动关机

- **触发判据**：挂载在 `shell.overlay` 的 `TurnEndRuntime`（`powertoys:turnend`）用 `useSessionStatus` 的选择器只取「哪些 session 正在 running」，拼成字符串。选择器只返回这一串布尔结果，`pendingInteraction` / `completionUnread` 的任何变化都不会重跑 effect。上一次快照里有、这一次没有的 session 就是刚结束的那一轮，被取消或失败的一轮同样成立。
- **一次性意图**：两个开关存在模块级 store 里，**不进 localStorage**。写入存储会让「几天前点过的一次关机」在下次启动时继续生效，这是最危险的一种持久化。触发后调用 `disarm()` 自动关闭；「恢复默认」同样会清空它们。
- **重复提醒**：是否停止重复只看 `alertRepeat`，不看 `alertArmed`。触发本身会把 `alertArmed` 置假，若把两者混在一起判断，刚启动的重复会被自己的触发立刻终止。
- **关机**：浏览器半身 POST `powertoys/shutdown`，由宿主半身注册的同名 exact 路由执行。路由先过 `connection.requestRejection()` 的 Host/Origin 与登录 cookie 围栏，再校验方法、`application/json`、body 形状与平台；`spawn('shutdown', [...])` 只传 argv，不拼 shell 字符串。重复排程会先 `/a` 取消旧的，避免堆叠。非 win32 一律 501，不执行任何命令。

## 三、本地安装与隔离验证

桌面 `desktop` profile 由 Electron 独占管理，`dsh plugin --profile desktop` 会被拒绝，因此使用 junction 挂载并修改 `cordis.patch.yml`（必须使用 `- insert:`，裸 `- id:` 为覆盖已有行）。

当 PATH 上的 `dsh` CLI 与桌面运行时版本不一致时，隔离验证直接调用桌面运行时内置的 `bin.js`：

```pwsh
node "<DSH安装目录>\resources\app\dsh\node_modules\@deepseek-ai\dsh\lib\bin.js" `
  --profile powertoystest --port 6333 --no-open
```

## 四、源码模块化结构与构建

宿主侧直接运行原生 Node ESM，浏览器侧由零依赖构建脚本 `scripts/build-client.mjs` 编译为单文件 `lib/client.js`（保持 0 运行时与开发依赖）：

```text
lib/
  index.js                     # 宿主总入口（Cordis 注册）
  host/
    auth.js                    # 统一宿主双轨鉴权守卫（兼容 DSH 0.3.0+ peer/admit 与 0.2.x）
    stats-projection.js        # powertoysStats 会话事件折叠投影
    shutdown.js                # /powertoys/shutdown 鉴权路由与安全护栏
    keep-awake.js              # /powertoys/keep-awake 长任务防休眠保活锁
    lifecycle.js               # /powertoys/lifecycle 重启/关闭（脚本宿主 + WMI 辅助进程）
    capabilities.js            # /powertoys/diagnostics 环境能力探测与只读诊断路由
    search.js                  # /powertoys/search 跨会话异步并发全文搜索
    taskbar-badge.js           # /powertoys/badge 任务栏提醒圆点
    remote-notify.js           # /powertoys/remote-notify 手机远程推送（7 通道）
    stats-summary.js           # /powertoys/stats-summary 跨会话 7 日效率总览
    export-md.js / updater.js / watchdog.js / watchdog-detector.js
  client.js                    # [自动生成] DSH 浏览器端单文件 bundle（30 模块）
src/client/
  react.js                     # React 运行时桥接
  constants.js                 # 常量、Slot IDs、存储键、MODULES 注册表与精准搜索匹配器
  format.js / styles.js / icons.js / audio.js
  components/                  # error-boundary.js（槽位崩溃隔离）, layout-stage.js
  utils/                       # tab-sync.js（Web Locks 选主与 BroadcastChannel 热同步）
  stores/                      # config.js（持久化）, turn-end.js（非持久化）, notify-bus.js, hub-bridge.js
  modules/                     # duration / explorer / find / export-md / reload / alert / turn-end / watchdog / snippets / composer-assist / content-tools / hub / reminders / layout-flight / remote-notify
  settings.js / index.js       # 设置页（Settings 2.0）与主装配
```

新增模块只需 4 步：
1. 在 `src/client/constants.js` 的 `MODULES` 注册元信息；
2. 在 `src/client/modules/<name>.js` 编写模块并登记到 `scripts/build-client.mjs` 的 `MANIFEST`；
3. 在 `src/client/index.js`（与按需 `src/client/settings.js`）挂接槽位；
4. 运行 `npm run build && npm test`（打包器会静态校验孤儿文件、DAG 无环、符号导出匹配、无顶层重名冲突与语法正确性）。

## 五、测试脚本与预览构建

| 脚本 | 作用 |
|---|---|
| `test/client-build.mjs` | 校验全部源码/宿主文件语法、`lib/client.js` 与 `src/client/**` 逐字节一致，及纯 ESM 模块直接导入单测 |
| `test/capabilities.mjs` | 脚本宿主探针（真实子进程）、路径解析、重启路由在脚本宿主不可用 / WMI 子进程被拦截时分别返回 409 `script-host-unavailable` / `wmi-spawn-blocked` 而非假成功、探针缺 `wmi` 字段时跳过检查、诊断路由只读 |
| `test/probe-encoding.mjs` | ASCII / 中文 / 中文+空格+全角三类临时目录下探针都必须通过，且解释器缺失仍应失败 |
| `test/v090-features.mjs` | 跨会话搜索（冷 `.zstd` 日志、多命中 `matches[]`、敏感信息脱敏）、配置导入导出与预设 |
| `test/v100-remote-notify.mjs` / `test/v100-stats-summary.mjs` | 远程推送 7 通道请求构造、加签与路由；7 日效率总览聚合与路由 |
| `test/v100-t0-foundation.mjs` / `test/v100-t1-pack.mjs` | T0 异步 Zstd / Web Locks 选主 / ErrorBoundary；T1 HTML 2.0 / Frecency / CSV / 双格式拷贝 / 草稿箱 / Token 估算 |
| `test/v100-dsh030-compat.mjs` / `test/v100-keep-awake.mjs` | DSH 0.3.0+ 与 0.2.x 双轨鉴权及全路由契约；长任务防休眠生命周期、设置页精准搜索匹配器 |
| `test/v110-issue1-and-snippets.mjs` / `test/v110-batch2-features.mjs` | Issue #1 修复（提示词排序/分组/模板变量、侧栏搜索抑制、0 字隐藏、草稿隔离）与任务栏四态进度条、上下文健康预警、Obsidian 直写、语义音效 |
| `scripts/host-compat-audit.mjs` (`npm run audit:host`) | 面向本机真实 DSH 安装包的四层纯只读兼容性审查（ASAR 契约 / 真实回环 HTTP+SSE / 真实磁盘会话回放 / 静态防回归） |
| `test/watchdog-detector.mjs` / `test/watchdog-route.mjs` | 看门狗检测算法（完整参数签名、跨步重复）与路由 |
| `test/hub-and-snippets.mjs` / `test/export-md-route.mjs` / `test/update-route.mjs` | 总控台与提示词库、导出路由、自更新路由 |
| `test/replay.mjs <jsonl>` | 插件折叠 vs 独立重算，逐字段对账 |
| `test/verify.mjs [jsonl]` | 审批扣除、未决审批不泄漏与中止清理（传入日志与 `$DSH_SESSION_STATS` 时可与官方 `sessionStats` 逐字段对齐） |
| `test/ask-fold.mjs` | 合成 8 分钟提问等待，8 项断言 |
| `test/ask-real.mjs <log>` | 真实日志双路对账，打印算法差值 |
| `test/client-registration.mjs` | vm 桩，断言槽位注册、无重复 id、每个 slot 只 inject 一次及 `powertoys.find` 快捷键契约 |
| `test/client-render.mjs` | 多根迷你 React + 假定时器 + 假 Web Audio + 假 IndexedDB，覆盖 6 项模块实时开关、快捷键透传、配置持久化、一键重置、本轮结束弹窗与旧版 `dsh-workbench` 无损迁移 |
| `test/shutdown-route.mjs` | 通过依赖注入测试 `/powertoys/shutdown` 路由方法门禁、鉴权、钳位、干跑与安全护栏 |
| `test/live-watch.mjs [秒]` | 每 2 秒采样当前会话，等待期间逐帧观察 |
| `test/fold-growth.mjs <基线>` | 折叠增量 vs 独立 step 跨度对账 |

常用命令：

```pwsh
# 修改 src/client/** 后重新生成 lib/client.js
npm run build
npm run build:check

# 一键运行全套离线检查与测试
npm test

# 预览卡片（从 lib/client.js 抽取 CSS 生成 preview/*.html）
npm run preview
python -m http.server 8899 --bind 127.0.0.1
# 浏览器打开 http://127.0.0.1:8899/preview/index.html

# 日志对账
node test/replay.mjs "<session>.jsonl"
node test/verify.mjs "<session>.jsonl"
```

会话日志为 zstd 压缩格式，测试脚本会自动解压；手工解压示例：

```pwsh
node --input-type=module -e "
import { readFileSync, writeFileSync } from 'node:fs'; import zlib from 'node:zlib'
writeFileSync('out.jsonl', zlib.zstdDecompressSync(readFileSync(process.argv[1])))" "$HOME\.dsh\sessions\...\session.v4.jsonl.zstd"
```

## 六、已知内部边界

- `toolMs` 含 `tool/call` → `approval/asked` 之间的毫秒级调度开销。
- `step/end` 是原子事件：跨基线的步骤会把基线之前那段一起结算，分窗口对账时需单独扣（见 `test/fold-growth.mjs` 的 `straddlerMs`）。
- 子代理工时不计入父会话，父侧只记 `subagent` 这一次调用的跨度。
- 查找的「当前会话」范围只覆盖已加载到 DOM 的消息；跨会话搜索命中后由前端自动翻载历史再定位，超长会话最多翻 45 页。
- DSH 历史按尾到头分页，没有「围绕某条消息载入」的接口，因此深层跳转要等占位「正在读取会话」消失。

## 七、跨会话搜索与一键定位（0.9.0+）

- **宿主侧**：`lib/host/search.js` 按五步合并结果：① DSH 原生 `sessionQuery` 的正文索引；② 会话标题匹配；③ 内存中存活会话的逐条扫描（补 CJK 子串与最新轮次）；④ 磁盘 `.jsonl.zstd` / `.jsonl` 冷会话扫描（多帧解压，按 mtime 缓存，排除 `origin: subagent`）；⑤ 对缺少 `matchSeq` / `matches[]` 的命中用磁盘数据补全。每个会话最多返回 12 处命中 `matches: [{ seq, turn, role, snippet, anchorPhrase }]` 与 `matchCount`；片段输出前对敏感串脱敏为 `[已脱敏]`。日志文件名由 `pickSessionLogFile` 动态选取。
- **前端侧**：点击命中后切换会话，等待占位消失、再用 `sessions` 服务的 `loadThrough(seq)` / `loadOlder()` 翻载历史，按 `anchorPhrase` 定位并高亮。`sessions` 通过可选子注入获取，不阻塞插件激活。

## 八、陌生环境健壮性设计（0.9.0+）

- **服务读取**：`getService(name)` 优先 `ctx.get(name)`，退化为带 try/catch 的直接读取，避免 Cordis 未注入属性异常被 React 事件处理吞掉。跳转会话入口 `openWorkspaceSession` 失败时弹出可见提示（自动去重不重叠）并写控制台警告。
- **故障隔离**：路由用 `registerIsolated` 注册，槽位用 `injectSlot` 注入，单个功能异常不会拖垮整个插件。
- **重启/关闭**：执行前用 `probeWsh` 真跑一次脚本宿主（`\uXXXX` 转义兼容中文用户名路径），并检测 `wscript → WMI Win32_Process.Create → wscript` 链路，不可用分别返回 409 `script-host-unavailable` / `wmi-spawn-blocked`；`spawnChecked` 观察退出码，非零返回 500。重启时优先通过任务栏固定的、指向 DSH 的快捷方式启动（未在多机验证）。
- **看门狗与导出**：工具签名用完整参数哈希，跨步重复才算循环，SSE 断线后回落轮询；导出读事件抛错时明确标注截断位置。

## 九、`v1.0.0` 增量（远程推送、7 日总览、长任务防休眠、Settings 2.0 与 DSH 0.3.0 适配）

- **手机远程推送**：宿主 `lib/host/remote-notify.js` 注册 `/powertoys/remote-notify`，把 `notifyBus` 的 `turn-completed` / `approval-needed` / `watchdog-alert` 转成 Bark、飞书（HMAC-SHA256 加签）、钉钉（SEC 加签）、企业微信、Telegram、ntfy 与通用 Webhook 请求，带 8 秒超时熔断与最近 15 条投递回执；前端 `src/client/modules/remote-notify.js` 负责「仅后台推送」闸门、最短耗时门槛（审批与看门狗免阈值）、15 秒同会话冷却与脱敏开关。凭据只存本机 `localStorage`，配置导出默认剥离并标记 `secretsRedacted`。
- **7 日效率总览**：`lib/host/stats-summary.js` 提供 `GET /powertoys/stats-summary?days=7`，按 mtime 缓存 + 多帧 Zstd 解压聚合跨会话时长（排除子代理），逐文件让出事件循环以免阻塞同进程的其他路由；前端复用顶栏耗时胶囊，在「本会话 / 7 日总览」间切换并渲染纯 SVG 柱状图与 Top 5 会话，不新增按钮。
- **长任务防休眠保活锁**：`lib/host/keep-awake.js` 提供 `GET/POST /powertoys/keep-awake`（Windows 经零黑窗 `csc.exe` Win32 `SetThreadExecutionState` 助手、失败自动回退隐藏 PowerShell，macOS 经 `caffeinate`，带 `DSH_POWERTOYS_NO_KEEP_AWAKE=1` 干跑开关）；前端在输入框提供独立咖啡杯开关（不触发关机待命），仅在有会话运行期间由 Leader 窗口保活，全部跑完或触发预定睡眠/关机前立刻释放。
- **DSH `0.3.0-rc.2` 双向兼容**：新增 `lib/host/auth.js` 统一适配 `0.3.0+` `webServer` 的 `auth: 'required'` + `peer.principal.kind === 'owner'`、`connection.admit(req)` 与 `0.2.x` `connection.requestRejection(req)`；前端适配 Lexical `[data-composer-input]` 与 `projectionValues.workingDirectory`。
- **Settings 2.0**：设置页顶部精准关键词过滤（仅匹配标题与显式 `keywords`，不误命中简介旁白，非标题命中附带 `含：<关键词>` 提示）、5 枚语义分类胶囊与一键展开/折叠全部模块详情；「一键健康自检」并发探测全部 8 条核心 Host 路由（含 `keep-awake` 与 `diagnostics`）的响应与耗时，并检测 CSS 高亮 API 与系统通知权限，可复制诊断报告。「插件更新」卡片仍锁死在作者徽标正上方。
- **T0/T1 底座与效率六件套**：Web Locks 多窗口选主 + `BroadcastChannel` 热同步、`StaticRange` + `TreeWalker` 查找缓存、全槽位 React `ErrorBoundary` 崩溃隔离；离线 HTML 导出 2.0、Hub Frecency 排序、表格 BOM CSV 导出、双格式富文本拷贝、按会话隔离草稿箱与中英代码 Token 估算。
- **配置 Schema v2**：完整兼容导入 `Schema v1` 备份；导出默认剥离全部远程推送 URL / Token / Secret，导入脱敏备份时保留本机已有凭据。
- **提示条与跳转入口**：`showPowertoysNotice` 在插入新提示前先移除页面上已有的 `[data-powertoys-notice]` 元素并清掉上一次定时器，连续失败只替换文案而不叠出两个固定定位 div；`openWorkspaceSession` 不再返回无人消费的 `{ ok, reason }`，改为 `void`，可见提示、`console.warn`、`openSession` 回退 `open` 与 `try/catch` 全部保留。

## 十、`v1.1.0` 增量（Issue #1 修复、任务栏四态进度条、上下文健康预警、Obsidian 直写与语义音效）

- **快捷提示词与输入框体验（Issue #1）**：`snippetsStore.add` 改为尾部追加并支持全局/分组内排序；新增 `snippetGroupOrderStore`（`全部` 置顶，接入 `BroadcastChannel` 热同步与 Schema v2 导入导出）；`extractSnippetVariables` / `resolveSnippetTemplate` 支持 6 个内置变量（`clipboard`/`selected`/`cwd`/`sessionTitle`/`date`/`cursor`）与自定义变量行内填写。输入框右侧调整为图标按钮前置、0 字自动隐藏 Token 胶囊；跨会话切换与点击发送按钮时通过 `reconcileSessionDraftSwitch` 严格清理/恢复草稿，杜绝空 `sessionId` 串话或发送后回魂。
- **工作区搜索关闭抑制（Issue #1）**：`createWorkspaceSearchDismissTracker` 维护已主动关闭的关键词集合，手动关闭 `FindBar` 派发 `FIND_DISMISS_EVENT`（含查找栏改词后关闭的场景），抑制重复自动重开直至侧栏搜索框发生真实编辑。
- **Win11 任务栏四态进度条**：扩展 `POST /powertoys/badge` 与 Win32 C# 助手支持 `progressState`（`none|indeterminate|normal|paused|error|keep`）、`progressValue` 与 `flash`，前端按优先级将运行中（绿）、待审批（黄）、看门狗告警（红）与空闲（清除）映射至任务栏并协调圆点显示。
- **上下文健康 / 腐烂预警与 Obsidian 直写**：`lib/host/watchdog.js` 新增 `evaluateContextHealth`（轮次阈值、工具连错、单文件反复修改）并在超标时发出防重 `context_rot` 告警，卡片支持一键触发 `POST /powertoys/export-obsidian`；该路由经 `lib/host/auth.js` 双轨鉴权，使用 `renderObsidianHandoffMarkdown` 生成 YAML Frontmatter + 问答目录，经 `sanitizeObsidianFilename` / `resolveUniqueObsidianPath` 防路径穿越与防覆盖落盘。
- **分场景语义音效**：`src/client/audio.js` 新增 `buildSemanticEarconPlan` / `playSemanticEarcon`（`turn-completed` / `approval-needed` / `watchdog-alert`），提供 ±1.5% 确定性频响微抖动并响应 `prefers-reduced-motion`（归零抖动 + 0.85 音量衰减），同时默认尊重既有经典铃声与自定义音频。
