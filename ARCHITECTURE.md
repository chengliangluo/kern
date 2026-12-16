# Kern 架构备忘录

> 更新：2026-12-15 · 阶段：M0 动工 · 项目目录：`C:\projects\kern`

## 1. 定位与优先级

Kern 是一款**轻量、极快、好看**的 Windows 文本编辑器，用来替代 VSCode 做纯文本编辑工作（查找替换、多行选中、多行编辑、去重、相同文本全选）。

优先级：**性能 > 编辑效率 > 美观**。

「原生桌面应用」的定义：交付物是一个原生 Windows 可执行文件，使用系统 WebView2 渲染 UI。若哪天不接受这个定义，才考虑 gpui / Floem 纯自绘路线。

## 2. 技术选型（已定）

| 层 | 选择 | 理由 |
|---|---|---|
| 桌面外壳 | **Tauri 2**（Rust） | 原生 exe、启动快、内存小；Windows 自带 WebView2 |
| 前端 UI | **TypeScript + Vite**，外壳手写 DOM（M0） | 轻、无框架开销；需要时再引入 Svelte |
| 编辑视图 | **CodeMirror 6** | 视口虚拟化、增量解析、多选区、成熟 |
| 文本核心 | **Rust crate `kern-core`**（ropey） | O(log n) 文本变更；可编译 wasm |
| 语法高亮 | **Lezer**（CM6 语言包）+ 自写 StreamLanguage | 当前支持 md/csv/sql/json/js/ts/yml/html/css/kql/nrql；Java 不支持 |
| 搜索 | CM6 search（M0）→ Rust `regex`/`aho-corasick`（大文件） | 交互内搜索零延迟；全量操作交给 Rust |
| 测试 | Vitest（后续）、Puppeteer-core + 本机 Edge（冒烟）、criterion（Rust 基准） | 全部本地可跑，不下载浏览器 |

**排除**：Electron（重）、Monaco（VSCode 换皮）、直接上 gpui/Floem（UI 从零写，M0 风险太大）。

## 3. 架构分层

```
┌────────────────────────────────────────────────────┐
│ Shell  Tauri 2 (src-tauri, Rust)                     │
│   窗口 / 菜单 / 文件对话框 / 单实例 / 自动更新        │
├────────────────────────────────────────────────────┤
│ Core  kern-core (crates/kern-core, 纯 Rust)          │
│   Rope 文本模型 · 行索引 · 搜索 / 替换 / 去重         │
│   （可编译 wasm，未来可零 IPC 跑在 WebView 里）       │
├────────────────────────────────────────────────────┤
│ UI  WebView2 + TypeScript (src/)                      │
│   CM6 编辑视图 · 标签页 · 状态栏 · 命令 / 快捷键      │
│   主题 token（CSS 变量，深浅色）                       │
└────────────────────────────────────────────────────┘
```

### 目录结构

```
kern/
├─ ARCHITECTURE.md          # 本备忘录
├─ README.md
├─ package.json             # 前端 + Tauri CLI
├─ vite.config.ts
├─ index.html               # 应用外壳
├─ src/                     # 前端（UI）
│  ├─ main.ts               # 应用装配
│  ├─ styles.css            # 设计 token + 外壳样式
│  ├─ samples.ts            # 示例文稿
│  ├─ actions.ts            # 快捷键 → 应用动作的注册表
│  ├─ keymap.ts             # VSCode 对齐的键位表
│  ├─ editor/               # CM6 配置、主题、语言、CSV、命令
│  ├─ platform/fs.ts        # 文件适配器（浏览器 / Tauri）
│  └─ ui/                   # tabs / statusbar / toast / shortcuts
├─ crates/kern-core/        # Rust 文本引擎（可 wasm）
├─ src-tauri/               # Tauri 外壳（Rust）
└─ tests/smoke.mjs          # Puppeteer 冒烟测试
```

## 4. 核心设计决策（ADR）

- **ADR-001 单一数据源**：文本永远只有一份权威副本。M0 在前端（编辑零延迟），Rust 只做无状态计算。`kern-core` 全部是纯函数，未来可以整体搬进 wasm 或反过来成为唯一数据源。
- **ADR-002 Rope 而非大字符串**：`ropey` 提供 O(log n) 插入删除；行索引增量维护；撤销存逆补丁，不存全文快照。
- **ADR-003 选区即事务**：多光标 = 一组 `{anchor, head}`；每次编辑是一个事务，所有选区经同一变换映射，再规范化、合并重叠。绝不逐个光标重排。
- **ADR-004 只渲染视口**：永远不全量重排/重绘；高亮增量且只算视口。
- **ADR-005 重活进 Rust**：全量替换、正则搜索、去重、排序走 Tauri command（rayon、可取消、进度事件）；IPC 只传命令与补丁，不传整篇文档。
- **ADR-006 键位对齐 VSCode**：见第 6 节，用户肌肉记忆优先；Kern 自有命令才另开键位。
- **ADR-007 主题走 CSS 变量**：CM6 主题与 HighlightStyle 全部引用 `var(--*)`，深浅色切换只切 `<html data-theme>`，不需要重配置编辑器。

## 5. 性能预算（验收标准）

| 指标 | 目标 |
|---|---|
| 冷启动 | < 300ms |
| 打开 10MB / 20 万行 | < 150ms，首屏可编辑 < 50ms |
| 输入延迟（5 万行文档） | P95 < 8ms |
| 5 万行全选后批量编辑 | < 100ms |
| 20 万行全文正则替换 | < 200ms（Rust 侧） |
| 10MB 文件常驻内存 | < 150MB |

度量：Rust 用 criterion；交互延迟用 Puppeteer 计时（keydown → 下一帧）；CI 每次跑基准防回退。

## 6. 快捷键规范（对齐 VSCode，Windows）

| 操作 | VSCode 默认 | Kern 状态 |
|---|---|---|
| 查找 | Ctrl+F | M0 实现（CM6 search） |
| 替换 | Ctrl+H | M0 实现（同一面板） |
| 下一个 / 上一个匹配 | F3 / Shift+F3 | M0 实现 |
| 选中下一个相同文本 | Ctrl+D | M0 实现 |
| 选中全部相同文本 | Ctrl+Shift+L | M0 实现 |
| 全选相同词 | Ctrl+F2 | ✅ 已实现 |
| 跳转行 | Ctrl+G | M0 实现 |
| 多光标加点 | Alt+Click | M0 实现 |
| 上 / 下加光标 | Ctrl+Alt+↑/↓ | M1 |
| 撤销 / 重做 | Ctrl+Z / Ctrl+Y（Ctrl+Shift+Z） | M0 实现 |
| 全选 | Ctrl+A | 原生 |
| 复制 / 剪切 / 粘贴 | Ctrl+C / X / V | 原生 |
| 切换注释 | Ctrl+/ | M0 实现（CM6） |
| 缩进 / 反缩进 | Tab / Shift+Tab（选中行） | M0 实现 |
| 块缩进 | Ctrl+] / Ctrl+[ | M0 实现（CM6） |
| 上 / 下移动行 | Alt+↑/↓ | M0 实现（CM6） |
| 复制行 | Shift+Alt+↓/↑ | M0 实现（CM6） |
| 删除行 | Ctrl+Shift+K | M0 实现（CM6） |
| 下方插入行 | Ctrl+Enter | M0 实现（CM6） |
| 保存 | Ctrl+S | ✅ 已实现（浏览器=下载，Tauri=写文件） |
| 另存为 | Ctrl+Shift+S | ✅ 已实现 |
| 打开文件 | Ctrl+O | ✅ 已实现 |
| 新建 | Ctrl+N | ✅（浏览器里 Ctrl+N 被浏览器占用，Tauri 里生效） |
| 命令面板 | Ctrl+Shift+P | ✅ 已实现 |
| 快捷键一览 | Ctrl+K Ctrl+S（和弦） | ✅ 已实现 |
| 切换主题 | Ctrl+K Ctrl+T（和弦） | ✅ 已实现 |
| Markdown 预览 | Ctrl+Shift+V | ✅ 已实现 |
| 字号增大 / 减小 / 重置 | Ctrl+= / Ctrl+- / Ctrl+0 | ✅ 已实现 |
| 关闭标签 | Ctrl+W | ✅ 已实现（Tauri；浏览器不可拦截） |

**Kern 自有键位（VSCode 无对应默认）**

| 操作 | 键位 | 说明 |
|---|---|---|
| 去重行 | Alt+Shift+D | 有选区时只处理选中行；空行保留 |

## 7. 里程碑

- **M0 ✅**：外壳、打开/保存、CM6 编辑、查找替换、Ctrl+D / Ctrl+Shift+L / Ctrl+F2、多光标、去重、主题、状态栏。
- **M1 ✅**：命令面板（Ctrl+Shift+P）、Ctrl+K 和弦、Tauri 文件对话框与写盘、快捷键面板、标签关闭、Markdown 预览、字号设置。
- **M2 ✅（核心）**：Rust 批量替换/去重命令、编码探测（chardetng + encoding_rs）、大文件模式（>2MB 关闭语法高亮）、bench 示例。基准（release，20 万行 / 11MB）：replace_all 200,000 处 ≈ 50ms，dedupe ≈ 156ms，line_col 44µs。
- **M3（部分）**：语言矩阵扩展为 md/csv/sql/json/js/ts/yml/html/css/kql/nrql（KQL/NRQL 为自写 StreamLanguage），Markdown 预览与字号设置完成。**tree-sitter 与键位自定义推迟**：Lezer 已是增量解析，且 KQL/NRQL 没有现成 tree-sitter 语法，收益低。
- **M4（部分）**：✅ 打包完成（release exe + MSI 机器级安装包 + NSIS 用户级安装包）；代码签名、自动更新、崩溃恢复未做。

## 8. 环境与验证状态

- 本机：Windows · Node 26 / npm 11 / git 2.49 · Rust 1.100.1 (MSVC) · VS Build Tools 2022（MSVC 14.44 + Windows SDK 10.0.26100）
- 国内镜像：RUSTUP_DIST_SERVER=rsproxy.cn、cargo sparse index=rsproxy.cn、项目 `.npmrc` 指向 npmmirror。
- 注意：`npm install` 新依赖、或大批量改动前端文件后，如果界面表现异常（旧样式、裸 HTML），先重启 vite dev server 再排查代码。
- 前端（已验证）：`tsc` 类型检查 + `vite build` 通过；Puppeteer + 本机 Edge 冒烟测试通过：空文档启动、语言矩阵用真实文件打开验证（md/csv/sql/json/ts/yml/html/css/kql/nrql）、键盘输入、Ctrl+D、Ctrl+F2、去重、Ctrl+F 面板、右键菜单、命令面板、Markdown 预览、Ctrl+K 和弦、字号快捷键、主题切换，零页面报错。
- Rust（已验证）：`cargo test -p kern-core` 6/6；`cargo build -p kern-desktop` 通过；桌面 exe 可启动并加载 WebView2。
- 基准（release，20 万行 / 11MB 文本）：`replace_all` 200,000 处 ≈ 50ms；`dedupe_lines` ≈ 156ms；`line_col` 44µs。
- M4 产物（自签名，证书 CN=Kern，thumbprint 46BF1C4F…）：`target/release/kern-desktop.exe`（10.4MB）；`target/release/bundle/msi/Kern_0.1.0_x64_en-US.msi`（4.16MB，机器级安装，需管理员）；`target/release/bundle/nsis/Kern_0.1.0_x64-setup.exe`（3.07MB，`installMode: currentUser`，装到 `$LOCALAPPDATA\Kern`，无需管理员）。三者与 `kern.cer` 均已上传 GitHub Release v0.1.0。SHA256：exe `4127D8…`、setup `279DF7…`、msi `73BBB1…`。
- 自签名签名：证书、PFX 与签名配置放在 `.signing/`（已 gitignore）。目标机器需先把 `kern.cer` 装进「受信任的根证书颁发机构」，否则仍显示未知发布者；自签名对 SmartScreen 公网声誉无效，正式分发需要真实代码签名证书。
- MSI 打包所需 WiX 因 GitHub 不可达，从 ghfast.top 镜像获取并通过官方 SHA256 校验后放入 `%LOCALAPPDATA%\tauri\WixTools-3.14.1`。
- 浏览器与 Tauri 的差异：Ctrl+N/Ctrl+W 等浏览器保留键只在 Tauri 里生效。
- 已知：前端单包约 687KB（gzip 237KB），桌面应用可接受；大文件模式阈值 2MB。


## 9. 工程约定

- 前端严格 TypeScript（`strict: true`），无框架依赖，DOM 集中在 `ui/`。
- 平台差异只在 `src/platform/fs.ts` 一处处理：浏览器用 file input / 下载，Tauri 用 dialog/fs 插件。
- Rust：`kern-core` 不依赖 Tauri，可独立测试与 wasm 编译。
- 提交信息：`feat: …` / `fix: …` / `perf: …` / `docs: …`。
