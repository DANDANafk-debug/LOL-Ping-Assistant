<h1 align="center"><img src="assets/textures/generic_ping.png" width="56" alt=""><br>LOL-Ping-Assistant (lolping 0.1.1)</h1>

<p align="center">
  采用浅色 macOS Liquid Glass 设计语言的桌面 AI 信号助手<br>
  在任意桌面窗口原地框选内容，通过 8 信号轮盘触发并发 AI 处理、悬浮流式阅读与本地图文收藏。
</p>

<p align="center">
  <a href="https://github.com/DANDANafk-debug/LOL-Ping-Assistant/releases/latest"><b>Windows 版下载</b></a> ·
  <a href="https://github.com/DANDANafk-debug/LOL-Ping-Assistant/releases/latest"><b>macOS 版下载</b></a> (Apple Silicon) ·
  <a href="https://github.com/DANDANafk-debug/LOL-Ping-Assistant/releases/latest"><b>Linux 版下载</b></a> (x64, 实验性)
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://github.com/DANDANafk-debug/LOL-Ping-Assistant/releases/download/v0.1.1/lolping-promo-horizontal-v11.mp4">
    <img src="docs/media/lolping-promo-horizontal-v11.gif" width="880" alt="LOL-Ping-Assistant 功能演示预览">
  </a><br>
  <sub>点击上方画面查看或下载完整 1080p 有声宣传视频：
    <a href="https://github.com/DANDANafk-debug/LOL-Ping-Assistant/releases/download/v0.1.1/lolping-promo-horizontal-v11.mp4"><b>lolping-promo-horizontal-v11.mp4</b></a>
    （仓库本地副本位于 <a href="docs/media/lolping-promo-horizontal-v11.mp4"><code>docs/media/lolping-promo-horizontal-v11.mp4</code></a>）
  </sub>
</p>

---

## 1. 项目解决什么问题

日常在浏览器、PDF、文档、IDE 或终端中阅读与排查问题时，使用传统网页或客户端 AI 往往需要反复执行：

> 截图 / 复制文字 → 切换窗口 → 粘贴并输入提示词 → 等待回答 → 切回原窗口 → 难以检索与沉淀

**LOL-Ping-Assistant** 将桌面手势轮盘与本地 OCR / OpenAI 兼容模型结合，把整个链路压缩到原地完成：

1. **零切换原地提问**：在任何窗口按住 **AI 键（默认 `Win` / `⌘`）+ 左键拖动**直接框选屏幕内容（文字、公式、报错或图片）。
2. **8 信号一键意图**：松手后弹出 8 信号轮盘，直接对应 8 种高频场景（解释、揪坑点、下一步、翻译、补背景、深入一点、唱反调、收藏标记），无需每次手写提示词。
3. **多任务并发悬浮卡片**：选区旁就近弹出浅色毛玻璃悬浮结果卡，流式 Markdown 呈现；可同时发起多个 AI 任务，互不取消。
4. **本地图文收藏与导出**：一键把「原始截图 + OCR 原文 + AI 结果」存进本地收藏区，支持检索、打标签，并导出为带相对路径图片的 Markdown 文档。

---

## 2. 主要功能

### 2.1 AI 框选助手与 8 信号轮盘
按住 **AI 键（默认 `Win`，可在设置中更改）+ 鼠标左键**拖动框选屏幕任意区域（`Esc`、右键或选区过小自动取消），松手后在选区旁弹出 8 信号轮盘：

| 原版信号 | AI 功能 | 行为与输出特点 |
| :--- | :--- | :--- |
| 危险 | **揪坑点** | 固定三段式输出：`## 坑在哪`、`## 常见误区`、`## 正确做法` |
| 推进 | **下一步** | 给出编号的可执行下一步行动清单 |
| 正在赶来 | **收藏标记** | 不弹结果卡，直接保存截图与 OCR 原文到收藏区并弹「已收藏」轻提示 |
| 全力进攻 | **深入一点** | 展开底层原理、细节与具体例子 |
| 请求协助 | **翻译** | 中英自动互译，保留术语与段落结构 |
| 需要视野 | **补背景** | 补充前置知识、上下文背景与核心概念 |
| 敌人消失？ | **解释** | 用通俗语言讲清含义，必要时举例 |
| 敌方视野 | **唱反调** | 以审稿人视角挑毛病、找逻辑漏洞与边界风险 |

### 2.2 本地 OCR 与自动识图策略
- **本地 OCR**：框选后自动在本地提取屏幕文字（Windows 使用系统 WinRT `OcrEngine`，并对中小尺寸区域通过 `BitmapTransform` Fant 插值放大 2~3 倍后识别，提升小字号识别率）。
- **自动发送策略**：无需手动切换模式——若在设置中开启「当前模型支持识图」，自动优先发送裁剪截图与本地 OCR 上下文；未开启时自动发送本地 OCR 文字。

### 2.3 多任务并发悬浮结果卡
- **浅色 Liquid Glass 外观**：Windows 11 启用系统浅色 Acrylic 材质模糊，Windows 10 平滑降级为半透明白底；16px 圆角卡片、柔和阴影、深色文字层级。
- **自由阅读控制**：自动避让选区就近弹出，顶部栏可拖动，四边四角可自由缩放大小，永久置顶直到主动点击 `✕` 关闭。
- **结构化 Markdown 渲染**：流式逐字渲染粗体高亮、标题、列表、引用块、代码块与表格；支持一键复制原始 Markdown 文本。
- **多任务并发**：一个任务正在输出时（例如「翻译」），可以继续框选发起下一个任务（例如「下一步」），每张卡片各自独立请求、独立重试与独立关闭，互不打断。

### 2.4 本地收藏区与导出 Markdown
- **双入口收集**：轮盘选「正在赶来（收藏标记）」，或在悬浮结果卡顶部点击 **「☆ 收藏」**（默认不自动进收藏）。
- **独立收藏区窗口**：可从系统托盘右键菜单「收藏区…」或设置页「AI 助手 → 正在赶来」内打开。
- **检索与整理**：支持关键词搜索（匹配 OCR 原文、AI 结果、标题、来源窗口）、标签筛选、查看完整截图、编辑标签与删除。
- **导出 Markdown**：生成 `lolPing-collections-<时间戳>/collections.md` 与同级 `images/` 目录，文档内通过相对路径 `![](images/<id>.jpg)` 引用图片。

### 2.5 设置与原版桌面信号 / 表情轮盘
- **设置页（7 个标签）**：`触发`、`开关`、`信号与声音`、`轮盘`、`表情`、`AI 助手`、`应用`。
- **接口与密钥管理**：支持 OpenAI、DeepSeek、OpenRouter、硅基流动、Ollama、LM Studio 及自定义 OpenAI 兼容接口；API 密钥使用系统原生加密（Electron `safeStorage`）存储在本地，不写入 `settings.json`；支持「检查密钥」拉取模型列表（不消耗词元，本地地址免密钥）。
- **原版桌面手势完整保留**：
  - `Alt` + 左键拖动：原版桌面信号轮盘（动画与音效）。
  - `Ctrl` + 左键拖动：原版表情轮盘（支持导入自定义 PNG/JPG/GIF/WebP 与音效）。
  - `Ctrl + Alt + P`：全局暂停/恢复手势。

---

## 3. 安装与启动方法

### 环境要求
- **Node.js**：`>= 22.12.0`
- **Windows**：Windows 10 / 11（x64，推荐 Windows 11 以获得系统级 Acrylic 毛玻璃效果），首次编译原生辅助程序需安装 Visual Studio C++ 构建工具。
- **macOS**：macOS 13+（Apple Silicon），首次编译原生辅助程序需安装 Xcode Command Line Tools，并在 **系统设置 → 隐私与安全性 → 辅助功能** 中授权。

### 方式一：使用项目自带的一键启动脚本（推荐）

- **Windows 用户**：
  直接双击项目根目录的 [`start-windows.bat`](start-windows.bat)（或在终端运行 `.\start-windows.bat`）。脚本会自动检查 Node.js、安装依赖（如未安装）、编译原生输入辅助程序并构建启动应用。
- **macOS 用户**：
  首次运行前先赋予可执行权限，然后双击 [`start-mac.command`](start-mac.command) 或在终端运行：
  ```bash
  chmod +x start-mac.command
  ./start-mac.command
  ```
  脚本会自动完成依赖安装、原生辅助程序编译、构建与启动。

### 方式二：手动从源码安装与构建
```bash
# 1. 安装依赖
npm install

# 2. 编译原生鼠标键盘钩子与截图辅助程序
npm run build:helper

# 3. 运行类型检查与单元测试
npm run typecheck
npm test

# 4. 开发模式启动，或构建后启动
npm run dev
# 或：
npm run build
npm run start
```

### 打包独立可执行文件（Windows）
```powershell
npm run dist
# 或使用本地 Electron 运行时离线打包免安装目录版：
$env:CSC_IDENTITY_AUTO_DISCOVERY='false'
.\node_modules\.bin\electron-builder.cmd --win dir --publish never --config.win.signAndEditExecutable=false --config.electronDist=node_modules/electron/dist
```

---

## 4. 使用方法

### 4.1 首次配置 AI 助手
1. 启动 lolping 后，点击右下角系统托盘图标（macOS 为顶部菜单栏图标）打开 **设置**，切换到左侧 **AI 助手** 页面。
2. 在 **服务商预设** 中选择常用平台（如 DeepSeek、OpenAI、Ollama 等）或选择自定义，确认 **API 地址**。
3. 输入 **API 密钥** 并点击 **保存密钥**（本地 Ollama / LM Studio 可留空）。
4. 点击 **检查密钥** 验证连通性；验证成功后，在 **模型名称** 下拉框中选择目标模型或手动输入模型 ID。
5. 如果所用模型支持图片理解，手动开启 **当前模型支持识图** 开关。
6. 可选：在页面顶部修改 **AI 键**（默认 `Win`，不可与信号键、表情键或暂停键冲突），或在下方展开各个信号自定义提示词模板。

### 4.2 日常操作速查
| 操作 | 快捷键 / 手势 |
| :--- | :--- |
| **AI 框选处理** | 按住 `Win`（macOS 为 `⌘`）+ 左键拖动框选 → 松手后在 8 信号轮盘中选定功能 |
| **直接收藏片段** | 框选后在轮盘选 **正在赶来（收藏标记）** |
| **取消框选或轮盘** | 按 `Esc`、点击右键，或框选区域过小 |
| **查看或导出收藏** | 右键托盘图标 → **收藏区…**（或在设置页 `AI 助手 → 正在赶来` 中打开） |
| **桌面发信号** | 按住 `Alt`（macOS 为 `⌥ Option`）+ 左键拖动 |
| **桌面发表情** | 按住 `Ctrl`（macOS 为 `⌃ Control`）+ 左键拖动 |
| **暂停 / 恢复** | `Ctrl + Alt + P`（macOS 为 `⌃⌥P`） |

---

## 5. 输入输出示例

### 示例 1：框选报错信息 → 选择「危险（揪坑点）」
- **输入（框选屏幕文字）**：
  ```text
  TypeError: Cannot read properties of undefined (reading 'map')
  at UserList.tsx:18
  ```
- **输出（悬浮结果卡流式 Markdown）**：
  ```markdown
  ## 坑在哪
  `UserList.tsx` 第 18 行在数据尚未返回时直接调用了 `.map()`，此时列表变量为 `undefined`。

  ## 常见误区
  以为接口请求在组件首次渲染前就已经完成，只写了 `items.map(...)` 而未处理初始空值。

  ## 正确做法
  1. 初始化状态为空数组 `useState([])`；
  2. 或在渲染时使用可选链兜底：`(items ?? []).map(...)`。
  ```

### 示例 2：框选英文文档 → 选择「请求协助（翻译）」，同时框选配置说明 → 选择「推进（下一步）」
- **并发输入**：
  - 任务 A 框选英文段落，选择 **翻译**；
  - 在任务 A 仍在流式输出时，再次框选终端命令说明，选择 **下一步**。
- **并发输出**：
  - 两个悬浮结果卡同时停留在各自选区旁并行输出，互不取消：
    - 卡片 A 输出地道中文译文（可单独点「复制」或「☆ 收藏」）。
    - 卡片 B 输出编号的下一步执行清单：
      ```markdown
      1. 运行 `npm run build:helper` 生成原生辅助程序；
      2. 运行 `npm test` 确认本地测试全部通过；
      3. 启动应用并在 AI 助手页完成密钥检查。
      ```

### 示例 3：点击「☆ 收藏」或使用「正在赶来」→ 导出 `collections.md`
- **输入**：在结果卡点击 **「☆ 收藏」**，随后在收藏区窗口勾选条目并点击 **「导出 Markdown」**。
- **输出（导出目录中的 `collections.md` 与 `images/`）**：
  ```markdown
  # 收藏区

  ## TypeError: Cannot read properties of undefined (reading 'map')

  - 时间: 2026-12-10 21:40
  - 来源: UserList.tsx - Visual Studio Code
  - 功能: 揪坑点
  - 标签: #react #bug

  ![](images/m4k9x2-a1b2c3.jpg)

  ### 识别原文

  > TypeError: Cannot read properties of undefined (reading 'map')
  > at UserList.tsx:18

  ### AI 结果

  ## 坑在哪
  ...
  ```

---

## 开源协议

本项目源代码基于 [MIT License](LICENSE) 开源；`assets/textures` 中的信号图标与 `assets/sounds` 中的音效版权归 Riot Games, Inc. 所有。
