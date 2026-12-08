# 更新日志（Changelog）

本文件记录 `dsh-powertoys` 各版本的功能新增、修复与行为变更。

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
