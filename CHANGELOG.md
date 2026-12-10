# 更新日志（Changelog）

本文件记录 `dsh-powertoys` 各版本的功能新增、修复与行为变更。

## [v0.9.1] - 2026-12-10 · 修复中文用户名下重启/关闭被误判为「脚本宿主不可用」

`v0.9.0` 发布后发现的回归：中文 Windows 用户名下，重启/关闭 DSH 会被自己的探针拦住，且提示指向错误的方向。本版本只修这一处，无其他变更。

### 🛡️ 修复

- **中文用户名下重启/关闭被误判为「脚本宿主不可用」**：
  - **现象**：点击「重启 DSH」或「关闭 DSH」，立刻返回 409 `script-host-unavailable`，提示「本机无法执行 Windows 脚本宿主…通常是 Windows 脚本宿主被禁用或被安全软件拦截」。用户按提示去排查火绒、组策略、`.js` 文件关联，全是白费。
  - **根因**：环境探针脚本以 `'ascii'` 编码写入，却把 `os.tmpdir()` 返回的路径原样嵌进去。`os.tmpdir()` 跟随 `%TEMP%`，中文 Windows 上是 `C:\Users\<中文名>\AppData\Local\Temp`；写成 ascii 后路径里的中文被压成乱码（实测「张三」变成空格+制表符），脚本指向一个不存在的路径、写不出 flag 文件，探针于是判定失败。
  - **影响面**：仅 `v0.9.0`（`capabilities.js` 为该版本首次引入，`v0.8.0` 无此文件不受影响）。用户名含非 ASCII 字符即触发，是中文用户的常见情形。
  - **关键事实**：真实的重启链路（`worker.js`）一直用 `jsAsciiString` 把路径转义成 `\uXXXX`、生成纯 ASCII 脚本，在中文路径下实测正常。**功能本来是好的，被自己的守卫拦住了。**
  - **修复**：探针改用 `\uXXXX` 转义路径，与 `lifecycle.js` 的既有做法统一。新增 `test/probe-encoding.mjs` 覆盖 ASCII / 中文 / 中文+空格+全角三种临时目录，并保留「解释器缺失仍应失败」的反向断言，防止过度修正成「探针永远通过」。
  - **升级方式**：设置页底部「插件更新」一键升级，或 `dsh plugin --profile <name> add dsh-powertoys`。

## [v0.9.0] - 2026-12-08 · 工作区搜索联动高亮、任务栏提醒圆点、多格式导出、配置预设与环境诊断

围绕「后台不漏看、跨会话秒定位、多格式带走、配置一键迁」四个高频场景完成 `v1.0.0` 前最后一块基础设施拼图，并搭好统一内部通知事件总线。

### ✨ 新增与体验升级
- **搜索框内建「跨会话」全文搜索（含三级上下文展开 + 一次点击翻载定位）与原生搜索联动（升级 `find` 模块）**：
  - 在现有液态玻璃查找栏内新增「**跨会话**」切换标签（零新增丑弹窗，合并 DSH 原生 `sessionQuery` 与多帧 `.jsonl.zstd` mtime 缓存冷扫描）：重启后未打开的冷会话、标题不含关键词或已归档会话均可秒搜正文，并自动过滤子代理与对摘录内敏感密钥脱敏；
  - 单会话命中多处时支持点击 **`▸ N 处`** 展开**三级上下文子列表**（逐条展示轮次、提问/回复角色与前后文高亮摘录）；点击会话或任意具体命中项即可自动恢复归档、连续翻载未加载的历史记录，并精准锚定居中高亮与呼吸闪光；
  - 同步保留左侧原生工作区搜索框点击联动定位高亮（可在设置页独立开关）。
- **后台提醒与可自定义任务栏圆点（新增 `reminders` 模块）**：
  - **Windows 桌面端任务栏图标叠加圆点**：新增鉴权路由 `/powertoys/badge`，基于无黑框 GUI 子系统助手调用 Win32 `ITaskbarList3::SetOverlayIcon`，后台会话完成或等待确认时在任务栏图标叠绘高清抗锯齿圆点；支持自由选择颜色（5 枚预设 + 取色器）与三档尺寸（小 / 中 / 大），切回窗口自动消点；
  - **网页端动态 Favicon 圆点**：非 Windows 桌面端自动降级为 Canvas 动态重绘标签页图标圆点 + 标题前缀；
  - **系统原生通知（按需开启）**：复用标准系统通知 API，任务完成或等待确认时在系统右下角弹窗并支持点击直达对应会话；支持切换「仅后台/失焦弹窗」或「总是弹窗」，并在设置页提供「测试圆点 / 清除圆点 / 测试通知」即时调试按钮。
- **导出增强：HTML / JSON 与按轮次范围切片（升级 `exportMd`）**：
  - 导出弹窗新增格式分段切换：**Markdown (`.md`)**、**单文件可打印排版网页 (`.html`)**、**结构化数据 (`.json`，Schema v1)**；
  - 新增**轮次范围切片**：支持「全部轮次」「最近 N 轮」「指定起止轮次（第 X～Y 轮）」；命令总控台同步新增导出 HTML / JSON 与清除圆点动作。
- **版本化配置导入导出与 3 套一键预设（设置页）**：
  - 新增 `Schema v1` 全量配置 JSON 导出与安全导入恢复（带严格版本与字段校验），并内置「标准全开」「极简纸盒专注」「无人值守守护」3 枚场景预设；
  - 设置页底部布局锁死不变：「插件更新」卡片依然固定在所有模块与复位条下方、作者徽标正上方。
- **环境诊断卡片（设置页）与 `/powertoys/diagnostics` 路由**：
  - 实测本机 `wscript.exe`（含真实 JScript 探针）、`csc.exe`、`powershell.exe`、`shutdown.exe` 与 Node `zstd` 是否可用，一键复制完整 JSON 报告；
  - 这样别人机器上的问题只需一段粘贴即可定位，不必远程复现。

### 🛡️ 修复

- **重启/关闭在安全软件（如火绒）环境下的静默失败**：环境探针新增 WMI 启动子进程链路检测（wscript → `Win32_Process.Create` → wscript）。链路被拦截时路由返回 409 `wmi-spawn-blocked` 并给出具体原因与放行建议，不再假装成功。
- **跳转会话失败不再静默**：`uiWorkspace` 缺失、被替换或没有 `openSession` 时，会弹出可见提示并写控制台警告；`openSession` 不存在时回退 `open`；调用抛错同样提示。看门狗提醒按钮、系统通知点击、完成/待确认通知共用同一入口。
- **重启后任务栏图标（尽力缓解，未在多机验证）**：重启时优先通过任务栏固定的、指向 DSH 的快捷方式启动，让新窗口沿用固定图标的身份；找不到快捷方式时回退为直接启动 exe。
- **重启/关闭 DSH 的静默失败**：`spawnChecked` 原先只等 `spawn` 事件或 120 ms 超时就当作成功，从不看退出码。`wscript.exe` 在 Windows 脚本宿主被组策略禁用、被安全软件拦截或 `.js` 关联被改走时，仍会正常启动并瞬间退出，于是路由返回 200、前端等满 10 秒才提示「未检测到窗口自动重启」。现在改为监听 `exit`/`close`：非零退出码直接 500 并带出退出码，辅助进程存活超过窗口期才视为成功。
- **「跳转该会话」无反应**：`ctx.uiWorkspace` 是 Cordis `Service`，跨 fiber 直接读属性会抛 `cannot get property "uiWorkspace" without inject`，异常被 React 事件处理吞掉，按钮表现为完全无反应。客户端新增 `getService()`：优先 `ctx.get(name)`，回退到带 try/catch 的直接读取，绝不让异常逃逸到事件处理器。
- **思考看门狗把正常 shell 探索误判为空转**：工具签名原先只取参数前 400 字符，而多步 shell 脚本的开头样板往往相同、差异在后面。实测一个真实会话的 487,080 次调用中，61,796 对「相同签名」里有 27,617 对参数实际不同，`pwsh` 因此被反复误报「以相同参数连续调用」。现在改为对完整参数取哈希。
- **看门狗把并行扇出误判为循环**：同一条消息里并发发出的多个工具调用共享一个 `step`，属于一次决策而非重复。实测该会话 339 个 step 全部包含多个调用。现在只有「签名相同且 step 不同」才计入重复，交替乒乓检测也先折叠同 step 的兄弟调用。
- **导出会话时静默截断**：长会话读取事件超出已加载窗口会抛错，原实现 `break` 后把半截日志当作完整内容导出，用户无从察觉。现在返回 `truncated` 标记，下载响应带 `x-powertoys-export-truncated` 头，界面状态栏注明在第几个事件处中断。
- **后台提醒可能卡住 20 秒**：任务栏圆点的 C# 助手编译失败后没有缓存，每次圆点更新都会重新调用 `csc.exe` 并等待最长 20 秒。现在失败结果缓存 10 分钟，期间直接返回失败原因。
- **命令总控台丢失失败原因**：总控收纳模式下顶栏菜单被隐藏，总控台是唯一的重启/关闭入口，但它原先只显示「操作失败（HTTP 500）」，不读宿主返回的具体说明。现在优先显示宿主给的 `message`。
- **看门狗断线后永久静默**：SSE 连接建立后再断开（宿主重启、代理空闲超时）时，客户端不会回落到轮询，报警就此停止且无任何提示。现在 `onerror` 会关闭连接并启动 4 秒轮询。
- **睡眠/关机请求可能永不返回**：`runCommand` 原先只监听 `error`/`exit`，进程挂住时 Promise 永不结算，HTTP 请求一直挂着。现在补 15 秒超时。

### 🧩 兼容性与健壮性

- **脚本宿主不可用时提前拒绝**：`/powertoys/lifecycle` 在执行前先跑一次真实的 JScript 探针（脚本必须写出 flag 文件才算通过），不可用直接回 409 `script-host-unavailable` 并说明具体原因，不再写入临时脚本、不再启动任何进程。
- **任务栏圆点误判不可用**：`csc.exe` 原先写死 `Framework64` 路径，只装了 32 位 .NET Framework 4 的机器会被判定为不支持。现在两个架构依次探测。
- **单个功能失败不再拖垮整个插件**：原先任意一条宿主路由注册失败、任意一个 UI 插槽注入失败，都会中断插件加载——后者连设置页一起消失，用户无从排查。现在 8 条路由与 4 处插槽各自隔离，失败只损失对应功能并在控制台说明。
- **睡眠/关机能力如实报告**：原先在 Windows 上无条件声明可用，从不检查 `powershell.exe` / `shutdown.exe` 是否存在；现在按实际探测结果返回，缺失时给出具体原因而不是点了没反应。相关命令也改为解析 System32 绝对路径，不再依赖 `PATH`。
- **会话日志文件名不再写死**：原先固定匹配 `session.v4.jsonl.zstd`，且用 `find()` 取数组第一个、不保证是最新那个（本机实测存在 v3/v4 并存的目录）。现在按扩展名筛选并取 mtime 最新者，未来版本号变化自动生效。
- **查找与大纲失配时给出提示**：`[data-chat-flow]` 是宿主 DOM 约定，失配时原逻辑退回全页搜索，用户会看到错位结果或「0 匹配」却不知原因。现在计数区标注「· 全页」，大纲空态提示当前 DSH 版本可能已更改该结构。
- **跨会话搜索降级可见**：运行时不支持 zstd 解压时，未打开的历史会话不参与检索，原先界面无任何提示。现在会说明「仅搜索已打开的会话」。
- **兼容性说明**：本插件全部代码路径都不依赖 PowerShell 7——重启/关闭走 `wscript.exe` + WMI，睡眠走系统自带的 Windows PowerShell 5.1，关机/休眠走 `shutdown.exe`。真正影响可用性的是 Windows 脚本宿主是否启用、.NET Framework 4 是否存在、以及安全软件是否拦截这些系统组件，现在这些都由环境诊断直接说明。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 新增 `lib/host/taskbar-badge.js`（`/powertoys/badge` 鉴权路由，按需编译并缓存零黑框 `/target:winexe` 助手，支持 `DSH_POWERTOYS_NO_BADGE=1` 测试开关）。
- 升级 `lib/host/export-md.js`：新增 `sliceBlocksByTurnRange`、`renderSessionHtml`、`renderSessionJson`、`renderSessionExport`，路由新增 `exportFormat=md|html|json` 与 `from`/`to`/`last` 参数，100% 向后兼容旧请求。
- 新增 `src/client/stores/notify-bus.js`（统一内部通知事件总线，为 `v1.0.0` 手机远程推送预留标准订阅入口）与 `src/client/modules/reminders.js`（`RemindersRuntime`、`applyFaviconBadge`、`syncHostTaskbarBadge`、`sendNativeNotification`）。
- `src/client/stores/config.js` 新增 `remindersPrefsStore`、`CONFIG_PRESETS`、`applyConfigPreset`、`exportAllConfig` 与 `importAllConfig`。
- 新增 `lib/host/capabilities.js`：`probeWsh`（真实 JScript 探针 + flag 文件校验，区分成功/未执行/超时）、四个系统组件路径解析器（均返回绝对路径或 `null`，不抛异常）、`detectEnvironmentCapabilities` 汇总报告，以及 `GET /powertoys/diagnostics` 鉴权路由（`?refresh=1` 绕过探针缓存，非 GET 返回 405）。
- `lib/host/lifecycle.js`：`spawnChecked` 改为监听 `exit`/`close`（非零退出码返回 500 `helper-exit-failed`），路由前置 `probeWsh` 探针（不可用返回 409 `script-host-unavailable`）；探针可经 `options.probeWsh` 注入以便离线测试。
- `lib/host/taskbar-badge.js`：`CSC_CANDIDATES` 双架构探测（`Framework64` → `Framework`），显式 `cscPath` 仍然优先。
- `src/client/index.js` 新增 `getService(name)`：先 `ctx.get(name)`，再以 try/catch 兜底直接读属性，避免未 `inject` 的服务访问在事件处理器中抛异常。
- `lib/index.js` 新增 `registerIsolated(label, register, ctx)`：8 条宿主路由全部经其包裹，单条注册失败只 `console.warn` 并返回 false，不再中断 `apply`。`src/client/index.js` 对应新增 `injectSlot(name, factory)` 包裹 4 处插槽注入。
- `lib/host/search.js` 新增 `pickSessionLogFile(files, dirPath, statImpl)`：按 `.jsonl.zstd` / `.jsonl` / `.jsonl.zst` 后缀筛选并取 mtime 最新者，同 mtime 时非 `_` 前缀优先；替换两处写死 `session.v4.jsonl.zstd` 的 `files.find()`。`searchAllSessions` 返回体新增 `coldSearchSupported`。
- `lib/host/watchdog-detector.js`：`buildToolSignature` 改为 `name::FNV-1a-64(完整参数)`（内联零依赖 `hashString`，替代 400 字符截断）；新增 `isCrossStepRepeat`（签名相同且 `step` 不同才算重复）与 `crossStepSequence`（`detectToolPingPong` 前折叠同 step 兄弟调用）。
- `lib/host/watchdog.js`：`toolHistory` 条目新增 `turn` / `step` 字段供跨步判定。
- `lib/host/shutdown.js`：`runCommand` 增加 15 秒超时与 `settled` 去重；`detectPowerCapabilities` 改用 `resolvePowershellExe` / `resolveShutdownExe` 实测（`'x' in options` 判断，避免显式 `null` 被 `??` 吞掉）；`powerCommandFor` / `cancelShutdown` 改用 System32 绝对路径。
- `lib/host/export-md.js`：抽出 `collectSessionEvents(session)` 返回 `{ events, truncated, reason }`，`readSessionEvents` 保持旧签名；导出路由新增 `truncated` / `truncatedReason` 字段与 `x-powertoys-export-truncated` 响应头。
- `lib/host/taskbar-badge.js`：`ensureBadgeHelperExe` 增加 10 分钟 TTL 的编译失败缓存。
- `src/client/modules/find.js`：新增 `scopeFallback`（搜索兜底）与 `outlineScopeFallback`（大纲兜底，与 `outlineItems` 合并为单次 DOM 扫描 `outlineScan`）。
- `src/client/modules/watchdog.js`：SSE `onerror` 降级为 4 秒轮询。
- `src/client/modules/export-md.js`：导出完成状态显示截断位置。
- `scripts/build-client.mjs` 打包清单扩展至 25 个 ESM 模块；新增 `test/v090-features.mjs` 与 `test/capabilities.mjs`（共 13 套测试套件，含严格 React Rules of Hooks #310 校验）。

</details>

## [v0.8.0] - 2026-12-08 · 纸盒总控台、快捷提示词库与长会话书签

新增可选的「总控收纳」极简布局与居中液态玻璃命令总控台，并补上常用提示词库与长会话星标书签；默认仍保持原有平铺排布，老版本升级零打扰。

### ✨ 新增与体验升级
- **双排布模式可选（平铺展开 / 总控收纳）**：
  - 默认保留现有顶栏 + 对话框平铺排布，可在 **设置 → DSH PowerToys → 界面排布方式** 随时一键切换；
  - 开启「**总控收纳**」后，全部顶栏与对话框按钮自动收进纸盒，全界面仅在**对话框右侧**保留 1 枚带实时状态微光点的纸盒总控按钮。
- **真实主界面「纸盒收纳 & 炸开飞行」全屏动效**：
  - 切换为总控时，所有已开启功能从顶栏与对话框真实位置沿发光贝塞尔弧线飞入纸盒并啪哒合盖，随后合盖纸盒滑入对话框右侧点亮总控盒按钮；
  - 取消总控时，目标按钮提前零抖动空白占位，纸盒炸开后**仅已开启的功能**拖着彩色弧形轨迹依次飞向右上角与对话框真实槽位，**飞到哪一个、哪一个才在原位显现**（在设置页切换后返回会话同样自动播放）。
- **液态玻璃命令总控面板（`commandPalette`）**：
  - 点击对话框总控按钮或按 `Ctrl/Cmd+Alt+Shift+P` 随时唤起（平铺模式亦可直达），模糊搜索 + 方向键/回车直达全部已开启工具、看门狗灵敏度切换、提示词插入与排布模式切换。
- **快捷提示词库（`snippets`）**：
  - 内置 4 条高频工程模板，支持分组检索、自定义增删、光标定位符 `{{cursor}}` 与一键注入输入框（兼容 React 受控文本框与富文本，非会话页自动降级复制到剪贴板）。
- **长会话书签（并入 `find` 大纲）**：
  - 会话大纲抽屉新增 `★ 书签` 筛选标签与每行一键标星按钮，长对话关键结论一步跳回。
- **插件内单独检查与下载更新（设置页底部）**：
  - 在设置页所有模块下方、作者链接徽章正上方新增「**插件更新**」卡片，支持一键检查 npm 最新版本（内置 npmmirror 镜像容灾回落）并单独下载安装更新本插件（自动保护本地开发链接目录）。

### 🛡️ 修复与优化
- **修复二级路由下宿主接口 404**：所有前端 `fetch` / `EventSource` 改用根路径解析（兼容 `dsh-app://app`、Web 根路径与反代 `<base>` 前缀），解决进入会话页或设置页后刷新菜单误报「需重启生效」与检查更新 404 的问题。
- **重构 Windows 桌面端「重启 / 优雅关闭 DSH」为无黑框秒级退出**：彻底抛弃 `powershell.exe` / `taskkill.exe`，改用 GUI 子系统 `wscript.exe` + 纯 WMI 脱离 Electron 进程树执行，零终端弹窗、重启后不绑定终端生命周期；优先终止主窗口再清扫进程树，约 0.5 秒干净完成；前端「刷新页面」永不置灰，超时解除锁定提升至 10 秒。
- **修复搜索栏与大纲书签的 React Hook 顺序问题**：修复 `FindBar` 提前 `return` 后调用 `useMemo` 引发的渲染崩溃（并在 `test/client-render.mjs` 微型 React 运行时内新增严格 Hook 顺序与数量校验，杜绝同类回归）。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 新增 `src/client/stores/hub-bridge.js` 与顶栏无头桥接 `SessionHeaderBridge`（`powertoys:header-bridge`），在总控收纳隐藏顶栏按钮时仍实时同步 `sessionId`、`cwd`、`sessionTitle`、`stats` 与 `nodes`。
- 新增 `src/client/modules/hub.js`（`HubComposerButton`、`CommandHubModal`、`buildHubCommands`、`scope_onHubKeydown`）、`src/client/modules/snippets.js`（`SnippetsComposerButton`、`insertTextIntoComposer`）、`src/client/modules/layout-flight.js`（真实坐标全屏 FLIP 纸盒收纳/炸开飞行层）、`src/client/components/layout-stage.js`（`LayoutModeStage` SVG 纸盒动效舞台）与后端 `lib/host/updater.js`（鉴权 `/powertoys/update` 检查与单插件更新路由）。
- `src/client/stores/config.js` 新增持久化存储 `layoutPrefsStore`（`dsh-powertoys:layout`）、`snippetsStore`（`dsh-powertoys:snippets`）与 `bookmarksStore`（`dsh-powertoys:bookmarks`），并纳入 `resetAllConfig`。
- `scripts/build-client.mjs` 打包清单扩展至 23 个 ESM 模块并重生成 `lib/client.js`；新增 `test/hub-and-snippets.mjs` 与 `test/update-route.mjs`，并扩展 `test/client-registration.mjs` / `test/client-render.mjs` / `test/shutdown-route.mjs`（共 11 套测试套件）。

</details>

## [v0.7.1] - 2026-12-07 · 思考看门狗进阶版（正文复读 / 工具乒乓 / 报错风暴 / 本轮静音）

把 `v0.7.0` 看门狗从「单步思考监控」升级为覆盖 **思考流 + 回复正文 + 工具链 + 整轮累计** 的全链路只读守卫，并新增一键「本轮静音」与设置页实时运行概览，照旧零侵入、绝不擅自强停。

### ✨ 新增与体验升级
- **正文输出复读死循环检测**：实时监测 `text-delta` 回复正文末尾的周期复读、编号套娃与句段刷屏（自动豁免代码块、表格与 diff，绝不对正常长文触发预算或发散误报）。
- **工具交替乒乓与改-测报错振荡**：除相邻同参空转外，新增周期 2 / 周期 3 交替乒乓检测（`A → B → A → B` / `A → B → C`），并识别「改代码 → 跑测试报错 → 再改 → 再报错」的语义振荡循环。
- **跨工具连续报错风暴**：连续多次调用不同工具仍全部失败时（保守 7 / 标准 5 / 敏感 4 次）立即弹红色警报并展示工具链与末次错误摘录，任一工具恢复成功后自动消除。
- **整轮累计空转温和预警**：跨多步统计本轮累计估算思考量与工具调用/失败频次，防「每步短考 + 调工具」多步原地打转却绕过单步预算。
- **本轮静音与可观测性升级**：
  - 告警浮条新增分类标签、本轮累计计数条与「**本轮静音**」按钮（本轮彻底免打扰，下一轮提问自动恢复）；
  - 设置页新增 3 枚检测维度独立开关（正文复读 / 工具循环与报错风暴 / 整轮累计空转）及只读实时监测状态条与内存中最近触发记录。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- `lib/host/watchdog-detector.js` 新增 `evaluateTextWindow`、`detectToolPingPong`（周期 2/3 精确签名乒乓 + 名称级报错振荡）、跨工具 `tool-error-storm` 与 `evaluateTurnChurn`，并在 `DEFAULT_WATCHDOG_CONFIG` / `WATCHDOG_PRESETS` 增加 `detectTextLoop` / `detectToolLoop` / `detectTurnChurn` 及分档阈值。
- `lib/host/watchdog.js` 扩展 `text-delta` 有界尾窗监测、整轮累计计数（`turnReasoningTokens` / `turnReasoningSteps` / `turnToolCalls` / `turnErrorCalls`）、`POST /powertoys/watchdog/dismiss` 支持 `scope: "step" | "turn"`，并在 `GET /powertoys/watchdog/state` 与 SSE 快照中补充 `stats` 与内存环形 `recentHistory`（上限 10 条）。
- `src/client/modules/watchdog.js`、`src/client/settings.js`、`src/client/stores/config.js`、`src/client/styles.js` 同步升级并重打包 `lib/client.js`（18 模块）。
- 扩展 `test/watchdog-detector.mjs`、`test/watchdog-route.mjs`、`test/client-render.mjs` 覆盖全部新增检测维度、静音与自动恢复逻辑。

</details>

## [v0.7.0] - 2026-12-05 · 思考看门狗（雷霆大思考检测与预警）与 AGPL-3.0 协议切换

专门治各种推理模型在折叠思考区里复读死循环、原地打转白烧额度的「雷霆大思考」——新增纯只读旁路思考看门狗，发现退化或发散超额第一时间弹出证据卡片提醒，同时不擅自强停，把决定权完全留给你。

### ✨ 新增与体验升级
- **思考看门狗（独立模块 `watchdog`，默认开启、随时可关）**：
  - **中英双语统一检测**：采用跨语言混合词元流与估算 Token（消除中英文字符 3 倍计量偏差），精准识别周期性段落复读、数字递增套娃复读、词元多样性塌缩与自我怀疑发散，并经过 189 个真实 DSH 会话（20,376 含思考单步）回测校准；
  - **红 / 黄两级清晰预警**：
    - **红色确认警报（`critical`）**：确认命中复读死循环或严重退化时弹出，默认联动提示音与桌面通知；
    - **黄色温和预警（`warning`）**：检测到明显发散打转或单步超过思考 Token 预算软帽时温和提示，默认静默不吵人；
  - **自带证据摘录 + 零侵入只读设计**：浮条直接附带命中的思考片段摘要，一眼判断真异常还是深度推理；支持「忽略本步」一键静默，**绝不拦截流式响应、绝不擅自中止模型输出**（需要停直接点原生停止按钮即可）；
  - **设置页自由微调**：在 **设置 → DSH PowerToys → 思考看门狗** 中提供 `保守 / 标准 / 灵敏` 三档灵敏度、单步 Token 预算软帽（`3000–60000`，默认 `10000`，填 `0` 关闭）、响铃与桌面通知开关，改动实时同步至宿主引擎。

### 📜 许可证变更说明（v0.7.0 起）
- 本项目自 **`v0.7.0`** 起将开源协议由 MIT 切换为 **`AGPL-3.0-only`**：
  - 日常个人或团队在桌面端 / 本地 DSH 中安装使用**完全免费无限制**；
  - 二次开发分发或修改后通过网络对外提供服务，须遵守 AGPL-3.0 同协议开源并保留原作者署名；
  - `v0.6.0` 及更早历史版本继续沿用原 MIT 协议，不受影响。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 新增纯函数跨语言检测引擎 `lib/host/watchdog-detector.js`：采用固定 `8,000` 字符尾窗（`O(W)` 有界内存）运行中英混合词元 4-gram 新鲜度/唯一率、周期复读与数字递增折叠检测，支持跨中/英/双语推理模型。
- 新增只读旁路宿主监听模块 `lib/host/watchdog.js`：被动订阅 `agent/assistant-stream`、`session/event` 与 `session/disposed` 官方广播，零拦截 `llm/stream`；挂载 4 条受 `connection.requestRejection` 同源/登录鉴权保护的路由：`GET /powertoys/watchdog/state`、`GET /powertoys/watchdog/stream`（SSE）、`POST /powertoys/watchdog/config`、`POST /powertoys/watchdog/dismiss`。
- 新增前端模块 `src/client/modules/watchdog.js`（打包清单扩展至 18 个 ESM 模块）与设置页联动配置项。
- 新增统一跨平台测试入口 `scripts/run-tests.mjs` 及两套看门狗单测 `test/watchdog-detector.mjs`、`test/watchdog-route.mjs`（共 9 套测试套件）。
- 为全部核心宿主与前端源码文件及 `lib/client.js` 产物补齐 `SPDX-License-Identifier: AGPL-3.0-only` 头，替换 `LICENSE` 为 GNU AGPL v3.0 原文。

</details>

## [v0.6.0] - 2026-12-04 · 一键导出纯净 Markdown 与长会话大纲导航

围绕长对话回溯与复盘归档补齐两项实用利器：会话顶部一键导出干净的 `.md` 记录，并在查找条里内置「跳提问 / 跳报错」大纲抽屉，翻几十轮长会话不再靠滚轮硬找。

### ✨ 新增与体验升级
- **一键导出纯净 Markdown（独立模块 `exportMd`）**：
  - 在会话头部新增下载图标，点击展开液态玻璃菜单，自由勾选「包含思考过程」「折叠附带工具调用」「附带 AI 耗时摘要」（与设置页双向实时同步并持久化）；
  - 支持直接**下载 `.md`**（中文文件名防乱码）或**一键复制 Markdown**，默认只保留干净对话正文与 `ask_user_question` 问答，剔除系统/技能注入噪音；
  - 读取完整持久化会话日志，即使几十轮历史未向上滚动也能全量导出；旧宿主未重启时自动降级导出已加载内容并提示。
- **长会话大纲导航（归入 `find` 模块 + 设置页二级开关）**：
  - 在会话内查找条新增「大纲」按钮，点击展开液态玻璃抽屉，按时间顺序列出每轮**提问**与**报错节点**，支持 `全部 / 提问 / 报错` 筛选；
  - 点击任意条目平滑滚动到对应消息位置并短暂高亮闪烁；
  - 在 **设置 → DSH PowerToys → 会话内查找** 下提供独立二级开关：关闭主查找时二级开关自动置灰，仅关闭大纲导航时查找功能照常运行。

### 🛡️ 兼容与主题修复
- **修复浅色/纯白主色主题下的按钮对比度**：主按钮（导出、闹铃、设置页主按钮）与滑块开启态圆点统一改用 DSH 官方对偶主题令牌（`--dsw-alias-button-primary-fill` / `--dsw-alias-label-primary-foreground`），避免白主色皮肤下出现白底白字或圆点不可见。
- **声明宿主兼容版本**：在 `package.json` 写入 `engines.dsh: ">=0.2.2-0"`，便于插件市场按宿主版本精准展示兼容性。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 新增宿主机鉴权路由 `GET /powertoys/export-md`（`lib/host/export-md.js`）：复用 `connection.requestRejection` 同源/登录校验，兼容 DSH 0.1.x（`events`）与 0.2.x（`snapshotEvents` / `eventAt` + `seq`），复用 `powertoysStatsDefinition` 折叠 AI 实际工作时长，支持 `format=json|md` 与 RFC 5987 文件名编码。
- 新增前端模块 `src/client/modules/export-md.js` 与持久化配置存储 `dsh-powertoys:export` / `dsh-powertoys:find`，更新零依赖打包清单（17 个前端 ESM 模块）。
- 新增宿主路由单测 `test/export-md-route.mjs` 并扩展 `test/client-render.mjs` 覆盖导出菜单、404 降级、大纲跳转与二级开关依赖。

</details>

## [v0.5.2] - 2026-12-02 · 液态玻璃快捷菜单与休眠自选

不用再反复切进设置页——本版本把任务完成响铃、关机 / 睡眠 / 休眠和 DSH 进程控制直接搬到了手边，点开即用。

### ✨ 新增与体验升级
- **输入框快捷开关 + 液态玻璃菜单**：在输入框右侧新增「🔔 本轮响铃」与「⏻ 本轮电源」快捷开关。从关切开时弹出半透明液态玻璃浮层微调参数，再点一次直接取消；所有改动与设置页双向实时同步，设置页原有控件完整保留。
- **电源动作支持关机 / 睡眠 / 休眠自选**：挂完长任务不必彻底关机，可在下拉菜单中按需选择「睡眠」或「休眠」，并一键切换 `30s / 60s / 180s` 倒计时。系统未开启休眠时会自动置灰该选项，避免误选失效。
- **右上角刷新与进程控制菜单**：点击头部刷新按钮展开液态玻璃菜单，集中提供「刷新页面」「重启 DSH（桌面端）」「关闭 DSH」三项操作；重启与关闭自带菜单内二次确认防误触，Web 端自动置灰重启项。

### 🛡️ 修复与防误触
- **已触发的关机倒计时永不“失联”**：即使中途关闭 `turnEnd` 模块、整页刷新或点击「恢复默认」，已经排程的系统倒计时弹窗与一键取消按钮仍会始终保留，随时可撤回；关闭模块时会立即清除未触发的待命意图。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- **零依赖模块化拆分**：宿主拆分为 `lib/host/{stats-projection,shutdown,lifecycle}.js` + 精简 `lib/index.js`；前端拆分为 `src/client/**`（16 个标准 ESM 模块）配合零依赖打包器 `scripts/build-client.mjs`（孤儿文件、严格 DAG、导出校验、同名冲突与语法五重检查），`npm run build` / `npm test` 零外部依赖运行。
- **休眠检测与安全倒计时**：宿主 `GET /powertoys/shutdown` 免管理员检测 `%SystemDrive%\hiberfil.sys`，系统未启用休眠时后端返回 HTTP 409；睡眠（`SetSuspendState`）与休眠（`shutdown /h`）由宿主定时器托管反悔倒计时，取消时直接清理定时器，不误触发 `shutdown /a`。
- **进程控制鉴权路由**：宿主机新增鉴权路由 `/powertoys/lifecycle`（支持 `DSH_POWERTOYS_NO_LIFECYCLE=1` 演练拦截；前端早于宿主更新时返回明确重启提示）。

</details>

## [v0.5.1] - 2026-12-01

### 新增与完善
- **任务完成闹铃弹窗**：本轮输出全部完成后在主界面右下角弹出闹铃提醒卡片（实时显示已响次数），点击「停止响铃」（或设置页内联停止按钮）立即停止重复响铃并关闭弹窗。
- **自动关机倒计时弹窗与一键取消**：触发延迟关机后在主界面显示 1 秒实时倒计时告警卡片与「立即取消关机」按钮（直接调用 `POST /powertoys/shutdown { cancel: true }`），刷新页面后自动向宿主机查询并恢复尚未到期的倒计时窗口。
- **主界面待命状态条**：开启完成提醒或自动关机待命后，右下角常驻轻量状态条（关机待命带警示标识），支持一键点 `×` 撤回待命。
- **关机路由安全校验与演练模式**：
  - 支持请求体 `{ dryRun: true }` 与环境变量 `DSH_POWERTOYS_NO_SHUTDOWN=1` 演练开关，返回完整模拟 `argv` 而不执行系统关机；前端同步渲染「DRY RUN」演练卡片，不误报真实关机。
  - 关机延迟下限在后端路由与前端输入框双端强制钳位至 `10–3600` 秒，避免 `0` 秒立即关机无反悔窗口。
  - 过期或外部 `shutdown /a` 取消后的旧关机记录在截止时间后自动失效，不再误报待执行状态。

### 修复与调整
- **修复重复响铃停铃死锁**：默认开启闹铃重复模式（默认间隔 `15s`），并解除重复开关/间隔/关机延迟输入框对 `alertArmed`/`shutdownArmed` 的禁用绑定，响铃期间随时可停，开启待命前亦可先调整参数。
- **多会话全空闲防误触**：改为仅在「至少一个运行中会话 → 全部运行中会话均完成」时触发完成提醒或自动关机，避免并行支线提问提前误触发。
- **清理仓库误提交文件**：移除根目录临时调试文件 `boot.html` 与 `served-client.js`。
- **补齐测试与文档**：`test/client-render.mjs` 扩展 39 项覆盖（弹窗停铃、一键取消关机、多会话防误触、干跑卡片、刷新恢复），`test/shutdown-route.mjs` 覆盖 29 项路由与安全校验，同步更新 `README.md`。

## [v0.5.0] - 2026-12-01

### 新增
- **本轮结束提醒与自动关机模块（`turnEnd`）**：
  - 新增纯内存、非持久化单次开关「本轮结束后提醒」与「本轮结束后关机」，触发一次或刷新页面即自动复位，不落盘 `localStorage`。
  - 宿主机 `lib/index.js` 新增 `/powertoys/shutdown` 路由（复用宿主同源与登录鉴权、仅限 Windows、使用 `spawn('shutdown', argv)` 无 shell 注入）。

## [v0.4.0] - 2026-11-28

### 重大变更
- **正式更名为 `dsh-powertoys`**：仓库原地更名为 `SparkforDream/dsh-powertoys` 并发布至 npm（`dsh-powertoys`），宿主投影键迁移至 `powertoysStats`，设置侧边栏入口更新为 **DSH PowerToys**。
- **模块化按项独立开关**：5 项核心功能（会话耗时徽章、工作区目录按钮、会话内查找、刷新页面按钮、需要确认时重复提醒）全部支持在设置页独立开关，即时生效无需刷新页面。
- **旧版无损迁移**：从 `dsh-workbench` 升级后首次加载自动迁移 `localStorage` 配置及 IndexedDB 自定义提示音。
- 重拍 4 张 `1280×820` 隔离实拍预览图并补齐单测。

## [v0.3.0] - 2026-11-24

### 初始发布
- 发布首个开源版本（原名 `dsh-workbench`）：提供 AI 实际工作时长统计（扣除审批与提问等待）、需要确认时重复提醒音、会话内查找、工作区目录按钮与一键刷新页面。
