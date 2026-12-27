<div align="center">

<h1>DSH PowerToys</h1>

<p><b>DeepSeek Harness (DSH) 模块化工作台效率百宝箱 · 纯 JS 零依赖 · 即时生效</b></p>

<p>
  <a href="https://github.com/SparkforDream/dsh-powertoys/releases/latest"><img src="https://img.shields.io/github/v/release/SparkforDream/dsh-powertoys?style=flat-square&label=Release&color=0078D4" alt="Latest Release" /></a>
  <a href="https://www.npmjs.com/package/dsh-powertoys"><img src="https://img.shields.io/npm/v/dsh-powertoys?style=flat-square&label=npm&color=cb3837" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/dsh-powertoys"><img src="https://img.shields.io/npm/dt/dsh-powertoys?style=flat-square&label=Downloads&color=2ea44f" alt="npm downloads" /></a>
  <img src="https://img.shields.io/badge/Dependencies-Zero-0078D4?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js >= 20" />
  <a href="https://space.bilibili.com/178820690"><img src="https://img.shields.io/badge/Bilibili-%E8%A7%86%E9%A2%91%E6%BC%94%E7%A4%BA-fb7299?style=flat-square&logo=bilibili&logoColor=white" alt="Bilibili" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-blue?style=flat-square" alt="AGPL-3.0 License" /></a>
</p>

<p>
  <a href="#快速安装">快速安装</a> ·
  <a href="#为什么需要-dsh-powertoys">核心场景</a> ·
  <a href="#体验对比">体验对比</a> ·
  <a href="#十二大核心模块">十二大模块</a> ·
  <a href="#界面预览">界面预览</a> ·
  <a href="#安全与防误触设计">安全设计</a> ·
  <a href="#开发者与源码">源码构建</a> ·
  <a href="#版本记录">版本记录</a>
</p>

<br />

<img src="preview/01-header.png" alt="DSH PowerToys 会话头部工作台预览" width="920" />

<p><sub>DSH 会话头部扩展与模块化开关 · 所有功能可在设置页独立启停，改动即时生效无需刷新</sub></p>

</div>

---

## 为什么需要 DSH PowerToys

用 DeepSeek Harness 跑长任务时，真正打断效率的往往是界面里几个反复出现的小痛点：

- **人工等待混进任务总耗时**：离开工位、开会甚至睡一觉回来，系统把等你审批和回答的时间全算进了 AI 耗时，看不清模型和工具到底忙了多久。
- **卡在弹窗或跑完了却没人叫**：审批弹窗提示音错过不候；挂着长任务跑完也无从得知，只能时不时切回窗口盯屏，晚上挂机也没法顺手定时睡眠或关机。
- **高频操作藏得深、来回切太打断心流**：临时想调响铃间隔、设一个本轮自动休眠，或更新插件后想重启 DSH，总得一层层钻进设置页或手动杀进程。
- **长会话翻找难、产出文件难直达**：几十轮对话里找一行报错容易搜出折叠的思考过程与草稿；AI 刚生成的截图或构建产物还得自己逐级翻目录。

DSH PowerToys 围绕 **模块化按需开关、手边液态玻璃直达、零外部依赖、防误触安全兜底** 四项原则构建——每一项工具都可以单独启停，关掉的功能立即隐藏入口并释放全部定时器与监听，零后台残留。

---

## 快速安装

本插件为纯 JavaScript、零外部依赖、无需构建步骤，按使用方式任选一种即可：

| 安装方式 | 适用场景 | 操作方法 |
| --- | --- | --- |
| **DSH 桌面端（推荐）** | **日常桌面端使用** | 进入 **设置 → 插件 → 添加插件**，输入 `dsh-powertoys`（或 `github:SparkforDream/dsh-powertoys`），安装后重启一次桌面端生效 |
| **Web 端 / CLI** | **`dsh web` 或自定义 profile** | 运行 `dsh plugin --profile web add dsh-powertoys`（或 `github:SparkforDream/dsh-powertoys`），重启 `dsh web` 生效 |
| **插件商店** | **在线浏览与安装** | 访问 [awesome-dsh-plugin.com](https://awesome-dsh-plugin.com/p/SparkforDream/dsh-powertoys/) 查看插件主页与说明 |

> 桌面端内置插件管理器会自动处理 `desktop` profile 挂载，无需手动编辑 `cordis.patch.yml`；Web 端卸载可执行 `dsh plugin --profile web remove dsh-powertoys`。

<details>
<summary><b>展开查看：从旧版 <code>dsh-workbench</code> 无损升级</b></summary>

本插件原名 `SparkforDream/dsh-workbench`，现已正式更名为 `SparkforDream/dsh-powertoys`（npm 包名 `dsh-powertoys`）：

1. 先卸载旧版 `dsh-workbench`（在桌面端插件页点击卸载，或移除旧版 junction 与 `cordis.patch.yml` 中的 `ui-workbench` 行，避免重复挂载）。
2. 安装 `dsh-powertoys` 并重启 DSH。
3. **配置无损自动迁移**：首次加载时自动从旧版 `localStorage`（`dsh-workbench:features` / `dsh-workbench:notify`）和 IndexedDB（`dsh-workbench-audio` 自定义提示音）迁移至新键名，原有设置与导入音频不会丢失。

</details>

<details>
<summary><b>展开查看：本地开发直连桌面端（Windows PowerShell）</b></summary>

将本地仓库目录通过 Junction 链接到桌面端 `desktop` profile（适合修改源码调试，普通使用者直接用上方桌面端安装即可）：

```powershell
New-Item -ItemType Junction `
  -Path "$HOME\.dsh\profiles\desktop\node_modules\dsh-powertoys" `
  -Target "<你的仓库本地路径>"
```

在 `$HOME\.dsh\profiles\desktop\cordis.patch.yml` 末尾追加（用 `insert:` 新增条目，避免与商店版重复挂载）：

```yaml
- insert:
    - id: ui-powertoys
      name: dsh-powertoys
```

保存后重启 DSH 生效。

</details>

---

## 体验对比

| 维度 | 默认 DSH 工作流 | 启用 DSH PowerToys 后 |
| --- | --- | --- |
| **耗时统计口径** | 人工等待审批 / 提问的时间混入总时长 | 自动扣除人工等待，只算 AI 实际干活时长；点开可见模型 / 工具 / 等待分项与按工具调用明细 |
| **审批与完成提醒** | 容易错过单次提示，任务跑完无主动提醒 | 卡审批按间隔持续响铃（处理即停）；支持本轮全部会话空闲后弹出闹铃，支持自定义本地音效 |
| **高频参数调节** | 需切出对话去设置页翻找开关与参数 | 输入框右侧直挂「🔔 响铃」「⏻ 电源」「☕ 防休眠」三个独立开关，互不干扰，关→开弹出液态玻璃菜单微调，再点即关闭，与设置页实时同步 |
| **长任务挂机守护** | 电脑中途自动睡死，或跑完后整晚空转 | 支持运行中自动持有系统防休眠锁（结束后自动释放），并可一键待命「关机 / 睡眠 / 休眠」与反悔倒计时 |
| **会话查找与大纲导航** | 默认查找易搜到折叠思考过程；历史多会话难以秒定位 | 跨会话 `.zstd` 异步全文检索（含三级命中预览）+ 页内 `StaticRange` 高亮查找 + 液态玻璃大纲抽屉（提问 / 报错 / ★ 书签） |
| **对话归档与内容带走** | 原生导出为原始 JSONL 日志包，人工难阅读 | 一键导出纯净 Markdown / 离线可切换暗亮主题的 HTML 2.0 / 结构化 JSON、一键直写 Obsidian 交接笔记、双格式富文本粘贴飞书/Word、表格一键导出带 BOM CSV |
| **离开工位手机闭环** | 切走窗口或离开工位后不知任务已完成或卡审批 | Win11 任务栏四态进度条 + 自定义颜色圆点 + 分场景语义音效 + 系统通知 + 7 通道手机远程推送（Bark/飞书/钉钉/企微/Telegram/ntfy/Webhook），多窗口自动选主不双推 |
| **插件更新与重启** | 需手动关窗口重开或找进程重启 | 右上角刷新按钮升级为液态玻璃菜单：一键刷新页面、重启 DSH（桌面端）、关闭 DSH（均带二次确认）；设置页支持一键自检与版本升级 |
| **雷霆大思考 / 死循环防护** | 模型在折叠思考区复读发散数万字白烧额度，肉眼难以及时发现 | 只读旁路思考看门狗实时监测中英混合词元流、上下文健康度（长轮次/连错/返工）与估算 Token，发现复读死循环或上下文腐烂立即弹出分级证据卡片并引导交接或联动提醒（不擅自强停） |

---

## 十二大核心模块

所有模块均可在 **设置 → DSH PowerToys**（Settings 2.0 支持关键词搜索、语义分类筛选、一键健康自检与 Schema v2 脱敏备份）中独立启停，改动即时生效：

| 模块 | 入口位置 | 核心能力与交互细节 |
| --- | --- | --- |
| **会话耗时与 7 日总览** (`duration`) | 会话头部徽章 | 实时展示扣除审批与提问等待后的 AI 实际工作时长；点开可在 **「本会话耗时分解」** 与 **「7 日 AI 效率总览（SVG 柱状图 + Top 5 活跃会话）」** 间切换 |
| **工作区目录按钮** (`explorer`) | 会话头部文件夹按钮 | 一键在系统文件管理器（Explorer / Finder / Files）中打开当前会话项目目录（自动跟踪动态 `workingDirectory` 投影） |
| **会话内查找与大纲导航** (`find`) | 头部放大镜 / 快捷键 | 页内 `StaticRange` 高亮查找（当前会话 / 整页）+ 液态玻璃大纲抽屉（提问 / 报错 / **★ 书签**）+ 原生侧栏搜索跳转自动高亮联动 |
| **多格式导出与内容工具** (`exportMd`) | 会话头部下载按钮 | 导出纯净 `.md` / 离线 HTML 2.0（暗亮主题切换、代码一键复制、打印优化）/ 结构化 `.json`（支持轮次区间裁切），支持一键直写 Obsidian 交接笔记，并内建双格式富文本复制与表格一键导出带 BOM CSV |
| **刷新与控制菜单** (`reload`) | 会话头部刷新按钮 | 液态玻璃菜单集中提供「刷新页面」「重启 DSH（桌面端专属）」「关闭 DSH」，带二次确认与 WSH/WMI 可用性显式诊断 |
| **需要确认时重复提醒** (`alert`) | 设置 → DSH PowerToys | 出现审批或提问弹窗时立即响铃并按设定间隔重复提醒，处理后自动停止；内置经典铃声与分场景语义音效（带防疲劳微抖动），支持导入 4 MB 以内本地音频与音量调节 |
| **本轮结束、电源与防休眠** (`turnEnd`) | 输入框工具栏 / 设置页 | 输入框右下角快捷开关 + 液态玻璃二级菜单：全部运行中会话空闲后自动响铃或执行 **关机 / 睡眠 / 休眠**；新增 **长任务运行中自动防休眠保活锁**（结束后即时释放，不阻塞定时睡眠） |
| **思考看门狗** (`watchdog`) | 全局只读旁路 / 设置页 | 实时监测思考流、回复正文复读、工具交替乒乓、跨工具报错风暴、整轮累计空转与长会话上下文腐烂（长轮次/连错/反复返工）；红/黄分级浮条附带命中原句、本轮统计、一键交接与「本轮静音」按钮，纯只读不强停模型 |
| **快捷提示词与输入辅助** (`snippets`) | 输入框右侧 / 命令总控台 | 内置常用工程模板并支持条目排序、自定义分组顺序、`{{cwd}}`/`{{date}}`/`{{clipboard}}`/`{{cursor}}` 及自定义模板变量行内填写（兼容 DSH 0.3.0 Lexical 输入框）；内建按会话严格隔离的防丢草稿箱与 0 字自动隐藏的 Token 实时估算胶囊 |
| **命令总控面板** (`commandPalette`) | 快捷键 / 对话框总控盒 | `Ctrl/Cmd+Alt+Shift+P` 随时模糊搜索执行全部工具（支持 Frecency 常用置顶）；开启「总控收纳」可将全部按钮收进对话框右侧单枚纸盒按钮（带真实坐标飞入/炸开动效） |
| **后台提醒与任务栏状态** (`reminders`) | 全局后台监听 / 设置页 | 后台任务完成或卡审批时弹出系统桌面通知（点击直达会话），并在 Windows 任务栏图标同步点亮自定义圆点与四态进度条（运行中绿/待确认黄/看门狗告警红/空闲清除） |
| **手机远程推送中枢** (`remoteNotify`) | 全局后台转发 / 设置页 | 零依赖支持 Bark、飞书、钉钉、企微、Telegram、ntfy 与通用 Webhook，带后台闸门、耗时门槛、去重冷却、隐私脱敏与一键测试（默认关闭，按需开启） |

<details>
<summary><b>展开查看：提醒与定时电源完整参数表</b></summary>

**需要确认时重复提醒（`alert`）**：

| 设置项 | 说明 |
| --- | --- |
| **提醒间隔** | `3–600` 秒，默认 `15` 秒 |
| **最长提醒** | 默认 `600` 秒，设为 `0` 表示不限 |
| **提示音与音量** | 内置「清脆双音」「短促脉冲」「柔和铃音」，支持导入 `4 MB` 以内本地音频并试听；音量 `0–100%`（默认 `60%`） |

**本轮结束提醒与电源动作（`turnEnd`）**：

| 设置项 | 说明 |
| --- | --- |
| **本轮结束后提醒** | 非持久化单次开关：全部运行中会话完成后弹出闹铃卡片并自动复位，点弹窗按钮立即停铃 |
| **重复提醒 / 间隔 / 最长时长** | 默认开启重复提醒（间隔 `3–600` 秒默认 `15` 秒，最长 `600` 秒，`0` 为手动停）；关闭重复则只响一次 |
| **电源动作** | 非持久化单次开关：支持下拉选择 **关机 / 睡眠 / 休眠**（自动检测 `%SystemDrive%\hiberfil.sys`，系统未启用休眠时自动置灰） |
| **反悔延迟** | `10–3600` 秒，默认 `60` 秒（内置 `30s / 60s / 180s` 快捷胶囊）；倒计时窗口期支持弹窗一键取消（关机亦支持 `shutdown /a`） |

</details>

<details>
<summary><b>展开查看：会话内查找快捷键与规则</b></summary>

- **打开**：点击头部放大镜按钮，或按 `Ctrl+Alt+Shift+F` / `Ctrl+Shift+F`（避开 DSH 默认的 `Ctrl+F`）；选中文字后唤起会自动填入搜索词。
- **导航**：`Enter` / `↓` 跳到下一处，`Shift+Enter` / `↑` 跳到上一处，`Esc` 关闭查找条。
- **范围切换**：默认仅搜索当前会话可见正文（自动排除折叠思考过程与输入框草稿），可点击查找条上的「会话 / 整页」切换。
- **关闭清理**：关闭 `find` 模块时立即清除全部高亮与 DOM 监听，并交还 `Ctrl/Cmd+Shift+F` 快捷键透传。

</details>

---

## 界面预览

<table>
  <tr>
    <td align="center" width="50%">
      <img src="preview/02-duration.png" alt="AI 实际工作时长与工具耗时分解" />
      <br />
      <sub><b>耗时分解面板</b>：扣除人工等待后的 AI 实际时长、分项拆解与按工具调用统计</sub>
    </td>
    <td align="center" width="50%">
      <img src="preview/03-find.png" alt="会话内查找高亮与实时计数" />
      <br />
      <sub><b>会话内查找</b>：页内精准高亮、实时计数与会话 / 整页范围切换</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="preview/04-alert.png" alt="DSH PowerToys 模块化开关与提醒设置" width="760" />
      <br />
      <sub><b>模块化开关与提醒设置</b>：各项功能独立启停、自定义音效导入与本轮结束动作配置</sub>
    </td>
  </tr>
</table>

> 以上均为演示环境效果截图，实际数据与界面以安装后的客户端为准。

---

## 安全与防误触设计

1. **单次非持久化电源待命**：本轮响铃与定时电源开关均纯内存运行、不写入 `localStorage`，触发一次或刷新页面即自动复位，绝不跨轮次或隔天误触发。
2. **已触发倒计时永不“失联”**：反悔延迟在前端与宿主路由双端钳位 `10–3600` 秒；一旦真实系统电源倒计时启动，即使关闭 `turnEnd` 模块、刷新整页或点击「恢复默认」，倒计时告警卡片与一键取消按钮仍会强制常驻，直到倒计时结束或手动撤回。
3. **多会话全空闲防误触 & 休眠硬件预检**：仅在「存在运行中会话 → 全部运行中会话均归于空闲」时触发本轮结束动作，避免并行支线提前误触发；宿主免管理员权限检测 `%SystemDrive%\hiberfil.sys`，系统未启用休眠时前端自动置灰、后端返回 HTTP 409 拦截。
4. **同源鉴权、二次确认与零风险演练**：宿主机 `/powertoys/shutdown` 与 `/powertoys/lifecycle` 路由全部复用 DSH 原生登录与同源校验，采用参数数组调用无 shell 注入；重启与关闭 DSH 均需菜单内二次确认；支持 `DSH_POWERTOYS_NO_SHUTDOWN=1` 与 `DSH_POWERTOYS_NO_LIFECYCLE=1` 演练环境变量，验证流程时不会真正执行系统命令。

---

## 开发者与源码

DSH PowerToys 采用 **零外部依赖** 的宿主路由 + 模块化 ESM 前端架构，内置零依赖打包器 `scripts/build-client.mjs`（含孤儿文件、严格 DAG、导出校验、同名冲突与语法五重静态检查），不依赖任何第三方构建工具链。详细口径与源码说明见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)。

<details>
<summary><b>展开查看：源码目录结构</b></summary>

```text
.
├── lib/
│   ├── index.js                 # Cordis 宿主插件入口与路由挂载
│   ├── client.js                # 零依赖打包输出的前端单文件产物
│   └── host/
│       ├── auth.js              # DSH 0.2.x / 0.3.0+ 统一宿主路由鉴权守卫
│       ├── capabilities.js      # /powertoys/diagnostics 环境能力探针
│       ├── export-md.js         # /powertoys/export-md 多格式（MD/HTML 2.0/JSON）导出路由
│       ├── keep-awake.js        # /powertoys/keep-awake 长任务防休眠保活锁
│       ├── lifecycle.js         # /powertoys/lifecycle 进程重启与关闭路由
│       ├── remote-notify.js     # /powertoys/remote-notify 7 通道手机远程推送路由
│       ├── shutdown.js          # /powertoys/shutdown 电源路由与 hiberfil.sys 检测
│       ├── stats-projection.js  # 会话事件流耗时投影（powertoysStats）
│       ├── stats-summary.js     # /powertoys/stats-summary 7 日 AI 效率汇总路由
│       ├── taskbar-badge.js     # /powertoys/badge Windows 任务栏圆点覆盖路由
│       ├── updater.js           # /powertoys/update 插件一键检查与更新路由
│       ├── watchdog-detector.js # 跨模型/中英混合词元思考退化与发散检测算法
│       ├── watchdog.js          # /powertoys/watchdog/* 只读旁路监听与 SSE 推送
│       └── zstd-sessions.js     # 多帧 .jsonl.zstd 解压与会话日志解析公共工具
├── src/client/
│   ├── index.js                 # 前端模块注册入口（含全槽位 ErrorBoundary 隔离）
│   ├── constants.js             # 模块清单与存储键定义
│   ├── settings.js              # Settings 2.0（搜索/分类/健康自检/Schema v2 备份）
│   ├── styles.js                # 界面与 Liquid Glass 液态玻璃样式表
│   ├── audio.js                 # 内置合成音与 IndexedDB 自定义音效引擎
│   ├── components/              # ErrorBoundary / 布局动效舞台
│   ├── stores/                  # 配置状态、turnEnd、notifyBus 与 hub-bridge
│   ├── utils/                   # Web Locks 多窗口选主与 BroadcastChannel 热同步
│   └── modules/                 # 12 模块 + composer-assist（草稿/Token）+ content-tools（富文本/CSV）
├── scripts/
│   ├── build-client.mjs         # 零依赖 ESM 前端打包与五重静态检查
│   ├── host-compat-audit.mjs    # 本地四层真实 DSH 宿主兼容性批量审查脚本
│   ├── run-tests.mjs            # 全量 22 套单测运行器
│   ├── release.mjs              # 一键检查与发布脚本
│   └── build-preview.mjs        # 预览截图生成脚本
└── test/                        # 22 套自动化单测（含 v1.1.0 特性、DSH 0.3.0 兼容、防休眠、T0/T1 覆盖）
```

</details>

<details>
<summary><b>展开查看：本地构建、测试与安全演练</b></summary>

**环境要求**：Node.js `>= 20`（零 `npm install` 依赖）。

```powershell
# 1. 从 src/client/** 重新打包 lib/client.js
npm run build

# 2. 校验打包产物与源码一致（不写盘）
npm run build:check

# 3. 运行全套 22 组自动化单测
npm test

# 4. 本地真实 DSH 宿主四层兼容性批量审查（直读本机 app.asar + 真实回环 HTTP/SSE + 真实磁盘会话回放）
npm run audit:host
```

若要在真实 DSH 客户端里验证定时电源、进程控制或防休眠交互而不触发真实系统动作，启动 DSH 前设置环境变量即可进入安全干跑模式：

```powershell
$env:DSH_POWERTOYS_NO_SHUTDOWN = "1"
$env:DSH_POWERTOYS_NO_LIFECYCLE = "1"
$env:DSH_POWERTOYS_NO_KEEP_AWAKE = "1"
```

</details>

<details>
<summary><b>展开查看：使用说明与已知边界</b></summary>

- 会话内查找仅覆盖当前已加载到页面的消息；查找更早历史时，先向上滚动加载。
- 子代理内部的耗时不并入父会话统计，父会话仅计入该次调用跨度。
- 本轮结束提醒判断的是「全部运行中会话回到空闲态」，因此被取消或失败的一轮同样会触发。
- 自动电源动作（关机 / 睡眠 / 休眠）目前仅支持 Windows，其他平台点击只会提示 `unsupported-platform`，不会执行任何系统命令。
- 电源动作倒计时结束后会真实执行，不确定时请先设置 `DSH_POWERTOYS_NO_SHUTDOWN=1` 演练确认。

</details>

---

## 版本记录

完整变更记录见 [CHANGELOG.md](./CHANGELOG.md)：

- **[`v1.1.2`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.2)**：面向 DSH `0.4.0` 原生会话全文搜索减负——移除自建跨会话搜索后端（`/powertoys/search`）与弹层抽屉，保留单会话页内高亮、大纲/书签与原生侧栏搜索跳转自动高亮联动。
- **[`v1.1.1`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.1)**：回应 Issue #1 后续反馈——移除快捷提示词弹层内常驻的排序按钮与拖拽，统一收敛至设置页并支持按分组筛选与组内重排，同时修复长提示词文案撑破卡片宽度对齐的问题。
- **[`v1.1.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.0)**：回应 Issue #1 社区反馈——新增快捷提示词条目/分组排序与动态模板变量、Windows 11 任务栏四态进度条、长会话上下文健康预警、Obsidian 一键直写交接笔记与分场景语义提示音，并修复工作区搜索关闭后重复弹出、输入框 0 字隐藏与跨会话草稿串话问题。
- **[`v1.0.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.0.0)**：首个正式大版本——新增 7 通道手机远程推送中枢、跨会话 7 日 AI 效率总览、长任务运行中自动防休眠保活锁、Settings 2.0（搜索/分类/健康自检/Schema v2 脱敏备份）、离线 HTML 2.0 / 富文本拷贝 / 表格 CSV / 防丢草稿箱 / Token 估算 / Frecency 排序六件套，并完成 DSH `0.3.0-rc.2` 双向兼容适配与多窗口选主/ErrorBoundary 底座加固。
- **[`v0.9.1`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.9.1)**：修复 Windows 用户名含中文时重启/关闭 DSH 脚本探针误判不可用的编码问题。
- **[`v0.9.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.9.0)**：新增跨会话冷盘 `.zstd` 全文搜索与工作区搜索联动高亮、Windows 任务栏自定义颜色提醒圆点、多格式/区间导出、配置预设与环境自诊断。
- **[`v0.8.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.8.0)**：新增可选「总控收纳」单按钮极简模式（位于对话框右侧）及设置页纸盒收纳/炸开轨迹动效、液态玻璃命令总控面板（`Ctrl/Cmd+Alt+Shift+P`）、本地快捷提示词库与长会话大纲星标书签。
- **[`v0.7.1`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.7.1)**：思考看门狗进阶升级——新增正文输出复读死循环检测、工具交替乒乓与改-测报错振荡、跨工具连续报错风暴、整轮累计空转温和预警、告警浮条「本轮静音」与设置页三维度独立开关及实时监测状态条。
- **[`v0.7.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.7.0)**：新增第八大模块 **思考看门狗（Watchdog）**（纯只读旁路实时检测中英双语思考复读死循环与发散超额，提供红/黄分级证据卡片、三档灵敏度与预算软帽，联动响铃与桌面通知、绝不擅自强停）；自本版本起许可证切换为 **AGPL-3.0-only**。
- **[`v0.6.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.6.0)**：新增一键导出纯净 Markdown 独立模块（液态玻璃勾选菜单 + 完整日志读取 + 复制/下载）、会话内查找内置长会话大纲导航（跳提问 / 跳报错 + 二级独立开关）、修复浅色/白主色主题按钮对比度并声明 `engines.dsh >=0.2.2-0`。
- **[`v0.5.2`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.5.2)**：输入框新增液态玻璃快捷响铃与电源开关、支持关机/睡眠/休眠自选与休眠文件自动检测、右上角升级为刷新/重启/关闭 DSH 液态玻璃菜单、加固已触发关机倒计时取消入口。
- **[`v0.5.1`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.5.1)**：新增本轮结束闹铃弹窗、自动关机倒计时与一键取消卡片、多会话全空闲防误触与干跑演练模式。
- **[`v0.4.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.4.0)**：正式更名为 `dsh-powertoys` 并上架 npm，升级六大模块独立开关与旧版配置无损迁移。
- **[`v0.3.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.3.0)**：首个公开版本（原名 `dsh-workbench`），提供 AI 实际工作时长、审批重复提醒、会话内查找、工作区目录与刷新按钮。

## 反馈与贡献

- **功能投稿与问题反馈**：欢迎在 [GitHub Issues](https://github.com/SparkforDream/dsh-powertoys/issues) 投稿你在 DSH 中遇到的顺手度痛点、新模块点子或体验问题，也欢迎直接提交 PR 一起完善这套百宝箱。
- **视频演示与更新动态**：各版本功能演示与后续开发动态同步发布在作者的 [B 站个人主页](https://space.bilibili.com/178820690)，欢迎关注或在评论区留言交流。

## License

本项目自 `v0.7.0` 起采用 **[GNU AGPL-3.0-only](./LICENSE)** 开源协议（Copyright © SparkforDream）：

- **日常安装与自用免费无限制**：个人或团队在本地桌面端或自用 DSH 环境中安装、使用本插件，不受任何限制。
- **二次开发与网络服务边界**：若基于 `v0.7.0` 及后续版本进行二次开发分发，或将修改后的版本通过网络对外提供服务，须遵守 AGPL-3.0 协议同步开源修改源码并保留原作者署名。
- **历史版本边界**：`v0.6.0` 及更早发布的历史版本仍沿用原 MIT 协议，不受本次切换影响。
