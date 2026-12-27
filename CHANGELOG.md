# 更新日志（Changelog）

本文件记录 `dsh-powertoys` 各版本的功能新增、修复与行为变更。

## [v1.1.2] - 2026-12-27 · 移除冗余跨会话搜索，聚焦单会话查找高亮与大纲（面向 DSH 0.4.0）

随着 DeepSeek Harness `0.4.0` 原生内置基于 SQLite trigram 索引的侧边栏会话全文搜索，`dsh-powertoys` 移除自建的跨会话搜索后端与抽屉以消除重复造轮子和冷盘 `.zstd` 扫描负担，聚焦官方尚未覆盖的「单会话内查找高亮 + 长会话大纲/书签 + 原生侧栏搜索联动高亮」。

### 🛡️ 精简与架构减负

- **移除自建跨会话搜索（`/powertoys/search` 与查找条「跨会话」抽屉）**：跨会话检索统一交由 DSH `0.4.0+` 原生侧边栏全文搜索承担；查找条仅保留轻快的「当前会话 / 整页」页内 `StaticRange` 高亮查找与「大纲（提问 / 报错 / ★ 书签）」抽屉。
- **完整保留原生侧栏搜索联动高亮**：在 DSH 原生侧栏搜完点击进入会话时，依然可按设置项自动打开页内查找并高亮命中内容（手动关闭后继续遵循关闭抑制规则），补齐原生全文搜索进会话后的页内定位体验。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 移除 `lib/host/search.js`（938 行）及 `GET /powertoys/search` 宿主路由；将 7 日效率总览共用的多帧 `.zstd` 解压与会话日志挑选工具下沉至独立轻量模块 `lib/host/zstd-sessions.js`（`decompressAllZstdFrames` / `decompressAllZstdFramesAsync` / `pickSessionLogFile` / `resolveDiskSessionsDir`）。
- 精简 `src/client/modules/find.js`、`src/client/index.js`、`src/client/styles.js` 与设置页健康自检探针（宿主鉴权路由收敛为 14 条，GET 路由 10 条）。
- 同步更新 `test/v090-features.mjs`、`test/v100-t0-foundation.mjs`、`test/v100-dsh030-compat.mjs`、`test/v110-issue1-and-snippets.mjs` 与 `scripts/host-compat-audit.mjs`。

</details>

## [v1.1.1] - 2026-12-27 · 精简快捷提示词弹层，排序管理统一收敛至设置页

回应 GitHub Issue #1 后续反馈，移除快捷提示词弹层内常驻的排序按钮，恢复单行紧凑分组与满宽对齐卡片，并把分组与条目调序统一收敛至设置页按组管理。

### ✨ 体验优化

- **快捷提示词弹层回归纯净使用态**：移除弹层内所有常驻 `‹ ›` 分组箭头、`↑ ↓` 条目箭头与拖拽交互，6 个常用分组可在单行内紧凑排布，点选插入更清爽。
- **设置页补强按分组筛选与组内重排**：设置页的分组标签升级为可点击筛选芯片，选中单个分组后支持只看该组并直接进行组内上下排序或拖拽重排，条目较多时更顺手；分组调序与弹层实时同步。

### 🛡️ 修复与优化

- **修复长标题/长正文提示词卡片宽度溢出**：补齐弹层提示词按钮与标题栏的 flex 收缩与单行省略约束，解决此前长文案将右侧布局撑歪、卡片右边缘参差不齐的问题。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 精简 `src/client/modules/snippets.js`（移除弹层内排序/拖拽状态与重复操作句柄，保留 `useSnippetGroupOrder` + `sortSnippetGroups` 顺序渲染与已删分组回退 `全部`）。
- 增强 `src/client/settings.js`（新增 `adminSnipGroup` 分组筛选态与组内槽位重排）与 `src/client/styles.js`（`.dsh-powertoys-snippet-pick` 补齐 `flex: 1 0 auto; min-width: 0; overflow: hidden;`、设置页管理列表限高滚动）。
- 同步更新 `test/v110-issue1-and-snippets.mjs` 回归断言，锁定弹层零排序按钮约束并覆盖设置页分组筛选重排。

</details>

## [v1.1.0] - 2026-12-24 · 任务栏四态进度条、上下文健康预警、Obsidian 一键交接与提示词模板变量

回应 GitHub Issue #1 社区反馈的全部 4 项修复与体验改进，并新增 Windows 11 任务栏四态进度条、长会话上下文健康预警、Obsidian 一键直写归档与分场景语义提示音，全程保持零运行时与开发依赖。

### ✨ 新增与体验升级

- **快捷提示词排序、分组顺序自定义与动态模板变量（升级 `snippets` 模块）**：
  - 新建提示词改为追加至列表末尾，支持条目的上下移动排序与分组内重排；
  - 新增分组标签顺序自定义（`全部` 始终置顶），支持持久化、跨窗口热同步与配置备份无损导入导出；
  - 支持内置变量（`{{clipboard}}`、`{{selected}}`、`{{cwd}}`、`{{sessionTitle}}`、`{{date}}`、`{{cursor}}`）自动替换，自定义变量（如 `{{变量名}}`）在弹层内提供行内填写框，确认后一键插入并定位光标。
- **Windows 11 任务栏四态进度条（升级 `reminders` 模块）**：
  - 在任务栏提醒圆点之外，通过 Win32 `ITaskbarList3` 将后台会话状态实时映射为任务栏底色进度条：运行中显示绿色跑马灯、卡审批/待确认切换为黄色暂停态、看门狗告警切换为红色错误态、全部空闲自动清除，与圆点按优先级协同（设置页可独立开关）。
- **长会话上下文健康 / 腐烂预警（升级 `watchdog` 模块）**：
  - 结合对话轮次、工具连续报错次数与同一批文件反复修改返工次数评估上下文健康度，检测到对话明显退化时弹出温和预警卡片，引导先导出交接笔记再开新会话继续推进（设置页可独立开关）。
- **一键直写 Obsidian 交接归档（升级 `exportMd` 模块）**：
  - 在设置页配置本机 Obsidian 归档目录后，可在导出菜单与上下文健康预警卡片中一键将当前会话格式化为带 YAML Frontmatter（标题、时间、会话 ID、工作区、轮次、标签）与问答目录的 `.md` 交接笔记直接落盘；自动清洗非法文件名、拦截路径穿越并在同名时自动递增编号防覆盖。
- **分场景语义提示音与防疲劳微抖动（升级 `alert` / `turnEnd` / `watchdog`）**：
  - 新增三组听声辨意的 Web Audio 语义提示音：任务完成（明亮上升双音）、等待审批（轻柔双拍脉冲）、看门狗预警（低通滤波低沉下降脉冲），自带 ±1.5% 微幅频响抖动缓解重复听觉疲劳（遵循系统减少动态偏好时自动归零并轻度降音），并继续兼容既有经典铃声与自定义音频（设置页可独立开关）。

### 🛡️ 修复与优化

- **工作区侧栏搜索关闭查找栏后不再反复自动重开**：记住已主动关闭的搜索词集合（含在查找栏修改搜索词后再关闭的场景），直到在左侧工作区搜索框实际编辑输入新关键词才会再次联动弹出。
- **输入框辅助栏排布优化与 0 字隐藏**：将输入框右侧快捷图标按钮调整至 Token 估算胶囊前方，并在输入框为空（0 字）时自动隐藏 Token 胶囊，减少视觉遮挡。
- **跨会话防丢草稿箱彻底隔离，杜绝串话与发送后残留**：修复空 `sessionId`、切换会话瞬间与点击发送按钮后的草稿同步边界，切换会话时严格清空或恢复对应草稿，点击发送后立即清除持久化记录。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 宿主新增 `POST /powertoys/export-obsidian` 路由（接入 `lib/host/auth.js` 双轨鉴权），配套 `renderObsidianHandoffMarkdown`、`sanitizeObsidianFilename`、`resolveUniqueObsidianPath` 防路径穿越与防覆盖辅助函数。
- 扩展 `POST /powertoys/badge`（`lib/host/taskbar-badge.js`）支持 `progressState`（`none|indeterminate|normal|paused|error|keep`）、`progressValue` 与 `flash` 字段并透传至无黑框 Win32 C# 助手。
- 宿主 `lib/host/watchdog.js` 新增 `evaluateContextHealth` 三维度评估与去重 `context_rot` 事件；前端 `src/client/audio.js` 新增 `buildSemanticEarconPlan` / `playSemanticEarcon` 纯函数规划与播放接口；`Schema v2` 配置纳入 `snippetGroupOrder`、`taskbarProgressEnabled`、`contextRotEnabled`、`obsidianDir`、`semanticEarcons`。
- 自动化测试套件扩充至 22 套（新增 `test/v110-issue1-and-snippets.mjs` 与 `test/v110-batch2-features.mjs`），全量通过 `npm run audit:host` 真实 DSH 宿主兼容性审查（覆盖至 DSH `0.3.0-rc.5`）。

</details>

## [v1.0.0] - 2026-12-14 · 手机远程推送中枢、7 日效率总览、长任务防休眠与 DSH 0.3.0 适配

首个正式大版本里程碑！坚持零运行时依赖与零开发依赖，补齐「移动端闭环守护、跨会话效率洞察、12 模块可治理设置页、长任务系统保活、SemVer 1.0 安全契约」并完成 DSH `0.3.0-rc.2` 双向兼容适配。

### ✨ 新增与体验升级

- **7 通道零依赖手机远程推送中枢（新增 `remoteNotify` 模块，默认按需开启）**：
  - 经由本机宿主路由转发（绕过浏览器 CORS、自动继承系统代理，8 秒超时熔断与最近 15 条投递日志回执）；
  - 原生支持 **Bark (iOS)**、**飞书机器人（交互卡片 + HMAC-SHA256 加签）**、**钉钉机器人（Markdown + SEC 加签）**、**企业微信**、**Telegram Bot**、**ntfy** 与 **通用 Webhook**；
  - 订阅统一 `notifyBus`（任务完成 / 卡审批 / 看门狗预警），内置仅后台推送闸门、最短耗时门槛（审批与看门狗免阈值直推）、15 秒同会话去重冷却、隐私脱敏模式与设置页一键测试推送。
- **跨会话 7 日 AI 效率总览面板（升级 `duration` 模块，零新增顶栏按钮）**：
  - 点击现有顶栏耗时胶囊即可在 **`本会话 | 7 日总览`** 间切换，内建纯 SVG 7 日活跃工作时长柱状图、今日/近 7 天/累计指标与最耗时活跃会话 Top 5（自动排除子代理）。
- **长任务运行中自动防休眠保活锁（升级 `turnEnd` 模块，默认按需开启）**：
  - 任意会话运行期间自动持有系统级防睡眠锁（Windows 经零黑窗 Win32 `SetThreadExecutionState` 助手、macOS 经 `caffeinate`），默认仅防系统睡眠并允许息屏（可选保持亮屏）；
  - 全部会话空闲瞬间自动释放锁，若同时预约了结束后睡眠/休眠/关机，先释放锁再触发电源动作，零冲突；输入框新增独立咖啡杯按钮一键切换（绝不误触关机待命），设置页与命令总控台同步支持。
- **Settings 2.0：模块搜索、语义分类、详情折叠与一键健康自检**：
  - 顶部新增精准关键词过滤框（仅匹配模块标题与功能关键词，不误命中简介旁白，非标题命中时附带 `含：<关键词>` 提示）、5 枚语义分类筛选胶囊（全部 / 导航与编辑 / 守护与提醒 / 洞察与导出 / 系统控制）与一键折叠/展开全部模块详情；
  - 新增「**一键健康自检**」卡片，并发探测全部 8 条核心 Host 路由响应与耗时、检测 CSS 高亮 API 与系统通知权限，支持一键复制诊断报告；
  - 底部「插件更新」卡片位置继续锁死在作者徽标正上方。
- **效率增强六件套（全部零依赖、设置页独立可关）**：
  - **离线 HTML 导出 2.0**：导出 `.html` 内建暗/亮主题一键切换、打印 / PDF 按钮、代码块右上角一键复制与 `@media print` 分页不切断保护；
  - **命令总控台 Frecency 智能排序**：按使用频次与 48 小时时间衰减自动置顶高频命令，支持一键清空记录；
  - **富文本双格式拷贝**：通过 `ClipboardItem` 同时写入 `text/html` 与 `text/plain`，粘贴到飞书、Word、Notion 自动保留表格与分级标题；
  - **对话表格一键导出 CSV**：在对话内 Markdown 表格上方自动挂载轻量「导出 CSV」按钮，严格 RFC 4180 转义并带 UTF-8 BOM 防 Excel 中文乱码；
  - **输入框按会话防丢草稿箱**：按 `sessionId` 严格隔离，400ms 防抖保存、发送瞬间同步清理、自动回收超 30 会话/14 天旧草稿，切会话或刷新不丢字；
  - **输入框中英代码混合 Token 估算胶囊**：零字典纯启发式实时显示预估 Token 与字数，超过 20k Token 温和预警。
- **配置 Schema v2 与安全契约升级**：
  - 完整向后兼容导入 `Schema v1` 备份；导出默认自动剥离所有远程推送 Webhook URL / Token / Secret（`secretsRedacted: true`），导入脱敏备份时自动保留本机已有凭据；
  - 跨会话长历史翻页轮询步长提速约 2 倍；新增 `CONTRIBUTING.md` 与 `SECURITY.md`。

### 🛡️ 修复与底座加固

- **DSH `0.3.0-rc.2` 宿主兼容适配（同时保持兼容 `0.2.x`）**：
  - 适配 `0.3.0-rc.2` 移除 `connection.requestRejection`、由 `webServer` 统一传入 `peer` 以及 `connection.admit` 返回 `{ peer } | { rejection }` 的鉴权变更，修复重启/关闭、自更新、诊断、远程推送与 7 日统计 5 条路由失效问题，并对非 owner 访客请求统一返回 403；
  - 适配 `0.3.0-rc.2` Lexical 富文本输入框（优先定位 `[data-composer-input]` 并通过选区 + `execCommand('insertText')` 同步编辑器状态），以及会话工作目录 `projectionValues.workingDirectory` 动态投影。
- **多窗口防双推与配置热同步**：基于 Web Locks API（`navigator.locks`）的选主机制与 `BroadcastChannel` 跨窗口通信，多开窗口时桌面通知、看门狗告警、防休眠心跳与手机远程推送严格只触发一次，配置修改跨窗口实时生效。
- **跨会话检索与页内高亮性能底座**：冷会话 `.jsonl.zstd` 扫描升级为异步并发解压（并发上限 4 + 逐项让出事件循环），不再阻塞宿主并发路由；页内查找新增 `TreeWalker` 文本节点缓存与 `StaticRange` 背景高亮。
- **槽位运行期崩溃隔离**：全部已注册 UI 槽位包裹 React `ErrorBoundary`，单模块渲染异常仅局部退化，不影响 DSH 宿主与设置页（设置页自带重试卡片）。
- **同步自 `v0.9.0` / `v0.9.1` 的基础修复**：涵盖中文用户名路径下探针 `\uXXXX` 转义、WMI 启动子进程链路 409 显式拦截、连续提示条去重叠、跳转会话显式报错与任务栏固定快捷方式启动缓解。

<details>
<summary>🔧 面向开发者：架构与接口变更</summary>

- 新增 `lib/host/auth.js` 统一宿主鉴权守卫，全部 11 个宿主模块（14 条路由）统一声明 `kind: 'exact'`、`auth: 'required'` 与 `handler(req, res, peer)`。
- 新增 `lib/host/keep-awake.js`（`GET/POST /powertoys/keep-awake`，支持 `DSH_POWERTOYS_NO_KEEP_AWAKE=1` 干跑开关与 `csc.exe` -> PowerShell 自动回退）。
- 新增本地四层真实宿主兼容性审查脚本 `scripts/host-compat-audit.mjs`（`npm run audit:host`）：自动校验本机 `app.asar` 宿主契约、真实回环 HTTP/SSE 鉴权矩阵（0.3.0+ & 0.2.x）、真实磁盘 `.v4.jsonl.zstd` 会话回放与静态防回归扫描。
- 客户端打包清单扩充至 30 个零依赖 ESM 模块，自动化测试套件扩充至 20 套（含 `test/v100-dsh030-compat.mjs` 与 `test/v100-keep-awake.mjs`）。

</details>

## [v0.9.1] - 2026-12-10

修复 `v0.9.0` 的一个问题：用户名含中文时，「重启 DSH」和「关闭 DSH」会报「脚本宿主不可用」而无法执行。

### 🛡️ 修复

- **用户名含中文时，重启/关闭 DSH 无法执行**：
  - 现象：点击「重启 DSH」或「关闭 DSH」，立即提示「本机无法执行 Windows 脚本宿主，重启/关闭无法完成」，并建议检查安全软件或组策略。实际脚本宿主正常，按提示排查无法解决问题。
  - 影响版本：仅 `v0.9.0`。Windows 用户名含中文（如 `C:\Users\张三`）时必现。
  - 现已修复，升级后重启/关闭恢复正常。

### 📦 升级方式

设置页底部「插件更新」一键升级，或 `dsh plugin --profile <name> add dsh-powertoys`。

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
- **思考看门狗把正常 shell 探索误判为空转**：工具签名原先只取参数前 400 字符，而多步 shell 脚本的开头样板往往相同、差异在后面，于是大量参数不同的调用被当成同一个。现在改为对完整参数取哈希。
- **看门狗把并行扇出误判为循环**：同一条消息里并发发出的多个工具调用共享一个 `step`，属于一次决策而非重复。现在只有「签名相同且 step 不同」才计入重复，交替乒乓检测也先折叠同 step 的兄弟调用。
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
- **会话日志文件名不再写死**：原先固定匹配 `session.v4.jsonl.zstd`，且用 `find()` 取数组第一个、不保证是最新那个（同一目录可能同时存在多个版本）。现在按扩展名筛选并取 mtime 最新者，未来版本号变化自动生效。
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
