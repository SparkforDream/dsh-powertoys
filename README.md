<div align="center">

<h1>DSH PowerToys</h1>

<p><b>DeepSeek Harness (DSH) 效率增强插件集：AI 真实耗时统计、审批提醒、会话查找导出与长任务守护</b></p>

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
  <a href="#核心功能">核心功能</a> ·
  <a href="#界面预览">界面预览</a> ·
  <a href="#安全说明">安全说明</a> ·
  <a href="#开发与构建">开发与构建</a> ·
  <a href="#更新记录">更新记录</a>
</p>

<br />

<img src="preview/01-header.png" alt="DSH PowerToys 会话头部工作台预览" width="920" />

<p><sub>所有模块均可在设置页单独开关，即时生效</sub></p>

</div>

---

## 快速安装

| 安装方式 | 适用场景 | 操作方法 |
| --- | --- | --- |
| **DSH 桌面端（推荐）** | 日常桌面端使用 | 进入 **设置 → 插件 → 添加插件**，输入 `dsh-powertoys`（或 `github:SparkforDream/dsh-powertoys`），安装后重启桌面端 |
| **Web 端 / CLI** | `dsh web` 或自定义 profile | 运行 `dsh plugin --profile web add dsh-powertoys`，重启 `dsh web` |
| **插件商店** | 在线浏览与安装 | 访问 [awesome-dsh-plugin.com](https://awesome-dsh-plugin.com/p/SparkforDream/dsh-powertoys/) |

> 桌面端插件管理器会自动完成挂载，无需手动编辑配置；Web 端卸载可执行 `dsh plugin --profile web remove dsh-powertoys`。

<details>
<summary><b>从旧版 <code>dsh-workbench</code> 升级</b></summary>

1. 先卸载旧版 `dsh-workbench`（避免重复挂载）。
2. 安装 `dsh-powertoys` 并重启 DSH。
3. 首次加载会自动迁移旧版配置与自定义提示音。

</details>

<details>
<summary><b>本地开发直连桌面端（Windows PowerShell）</b></summary>

```powershell
New-Item -ItemType Junction `
  -Path "$HOME\.dsh\profiles\desktop\node_modules\dsh-powertoys" `
  -Target "<你的仓库本地路径>"
```

在 `$HOME\.dsh\profiles\desktop\cordis.patch.yml` 末尾追加并重启 DSH：

```yaml
- insert:
    - id: ui-powertoys
      name: dsh-powertoys
```

</details>

---

## 核心功能

所有模块均可在 **设置 → DSH PowerToys** 中按需开关，并支持关键词筛选、场景预设、环境检测与配置导入导出：

| 模块 | 入口 | 说明 |
| --- | --- | --- |
| **会话耗时与 7 日总览** (`duration`) | 会话顶部徽章 | 扣除人工审批与提问等待后的 AI 实际工作时长；点击可看分项明细与近 7 日活跃趋势 |
| **工作区目录** (`explorer`) | 会话顶部文件夹图标 | 一键在系统文件管理器中打开当前会话目录 |
| **会话内查找与大纲** (`find`) | 顶部放大镜 / `Ctrl+Shift+F` | 页内高亮查找（当前会话 / 整页）、提问/报错/书签大纲，以及从左侧搜索打开会话后自动定位高亮 |
| **导出会话与内容工具** (`exportMd`) | 会话顶部下载图标 | 导出 Markdown、离线网页 HTML 或 JSON（支持按轮次导出），支持直写 Obsidian 交接笔记、复制为富文本、对话表格导出 CSV |
| **刷新与控制菜单** (`reload`) | 会话顶部刷新图标 | 集中提供刷新页面、重启 DSH（桌面端）与关闭 DSH（均带二次确认） |
| **审批重复提醒** (`alert`) | 设置页 | 出现审批或提问弹窗时按间隔重复响铃，处理后停止；支持区分事件提示音与导入 4 MB 以内本地音频 |
| **本轮结束、电源与防休眠** (`turnEnd`) | 输入框右侧 / 设置页 | 全部运行中会话结束后自动响铃，或延迟执行关机 / 睡眠 / 休眠；支持长任务运行期间阻止电脑自动休眠 |
| **思考看门狗** (`watchdog`) | 全局监听 / 设置页 | 监测思考复读、正文刷屏、工具死循环、连续报错及过长会话，弹窗提示并支持响铃或本轮静音，仅提示不中断输出 |
| **快捷提示词与输入辅助** (`snippets`) | 输入框右侧 / 设置页 | 一键插入常用提示词模板，支持分组排序与模板变量填写；内置按会话保存草稿与输入字数/Token 估算 |
| **命令总控面板** (`commandPalette`) | `Ctrl+Alt+Shift+P` | 模糊搜索并执行全部功能（常用命令自动置顶）；开启「总控收纳」可将界面按钮收进单个入口 |
| **后台提醒与任务栏状态** (`reminders`) | 全局监听 / 设置页 | 后台完成或等待确认时弹系统通知，并在任务栏图标或标签页显示提醒圆点与任务栏进度状态（Windows） |
| **手机远程推送** (`remoteNotify`) | 设置页 | 将完成、审批与告警推送到 Bark、飞书、钉钉、企业微信、Telegram、ntfy 或 Webhook，支持后台过滤与防打扰冷却 |

<details>
<summary><b>查找快捷键与使用说明</b></summary>

- **快捷键**：`Ctrl+Alt+Shift+F` 或 `Ctrl+Shift+F` 打开查找条，`Enter` / `↓` 下一处，`Shift+Enter` / `↑` 上一处，`Esc` 关闭。
- 会话内查找仅覆盖当前已加载到页面的消息；更早历史请先向上滚动加载。
- 子代理内部耗时不并入父会话，父会话仅计入该次调用跨度。
- 自动电源动作（关机 / 睡眠 / 休眠）目前仅支持 Windows，且系统未开启休眠时对应选项会自动置灰。

</details>

---

## 界面预览

<table>
  <tr>
    <td align="center" width="50%">
      <img src="preview/02-duration.png" alt="AI 实际工作时长与工具耗时分解" />
      <br />
      <sub><b>耗时分解</b>：扣除人工等待后的 AI 工作时长与工具明细</sub>
    </td>
    <td align="center" width="50%">
      <img src="preview/03-find.png" alt="会话内查找高亮与实时计数" />
      <br />
      <sub><b>会话内查找</b>：页内高亮、计数与范围切换</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="preview/04-alert.png" alt="DSH PowerToys 模块化开关与提醒设置" width="760" />
      <br />
      <sub><b>设置面板</b>：模块独立开关、提示音与电源提醒配置</sub>
    </td>
  </tr>
</table>

---

## 安全说明

1. **定时电源仅单次生效**：本轮响铃与关机/睡眠/休眠开关只保存在内存中，触发一次或刷新页面即复位。
2. **倒计时常驻可取消**：电源延迟限制在 `10–3600` 秒，倒计时启动后取消入口常驻界面，直至执行或手动取消。
3. **本机权限与脱敏**：宿主路由均复用 DSH 登录与同源鉴权，仅允许本机拥有者调用；导出配置备份时默认不包含远程推送密钥。更多细节见 [SECURITY.md](./SECURITY.md)。

---

## 开发与构建

环境要求：Node.js `>= 20`（无外部依赖）。架构与测试细节见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)。

```powershell
npm run build        # 从 src/client/ 打包 lib/client.js
npm run build:check  # 校验源码与产物一致
npm test             # 运行自动化测试
npm run audit:host   # 针对本机 DSH 运行兼容性检查
```

---

## 更新记录

完整记录见 [CHANGELOG.md](./CHANGELOG.md)：

- **[`v1.1.3`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.3)**：修复 Windows Node 20.12+/26 下插件一键更新 `EINVAL` 与并发竞态，并加固导出转义、防休眠子进程清理、任务栏徽章与统计日历分桶边界。
- **[`v1.1.2`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.2)**：面向 DSH `0.4.0` 原生会话全文搜索移除自建跨会话搜索，精简界面与文档冗余文案，并修复防休眠多标签页选主错误。
- **[`v1.1.1`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.1)**：移除快捷提示词弹层内排序按钮，统一收纳至设置页按分组管理，并修复长提示词卡片宽度溢出。
- **[`v1.1.0`](https://github.com/SparkforDream/dsh-powertoys/releases/tag/v1.1.0)**：新增提示词排序与模板变量、Windows 任务栏进度状态、长会话提醒、Obsidian 直写交接笔记与按事件区分提示音。

## 反馈与协议

- 问题反馈与建议请提交 [GitHub Issues](https://github.com/SparkforDream/dsh-powertoys/issues)；演示视频同步发布在 [Bilibili](https://space.bilibili.com/178820690)。
- 自 `v0.7.0` 起采用 **[GNU AGPL-3.0-only](./LICENSE)** 协议（`v0.6.0` 及更早版本沿用 MIT）。
