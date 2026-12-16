# Kern

轻量、极快、好看的 Windows 文本编辑器。

## 开发

```sh
npm install
npm run dev        # 浏览器里的编辑器外壳 (http://localhost:1420)
npm run build      # 类型检查 + 打包
npm run test:ui    # Puppeteer 冒烟测试（需先 build 并启动 preview）
```

桌面外壳（需要 Rust + MSVC Build Tools）：

```sh
npm run tauri dev
```

## 目录

- `src/` 前端 UI（CodeMirror 6）
- `crates/kern-core/` Rust 文本引擎
- `src-tauri/` Tauri 桌面外壳
- `ARCHITECTURE.md` 架构备忘录与决策记录
