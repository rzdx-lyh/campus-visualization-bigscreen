# 智慧校园数据可视化大屏

基于 Vue 3、Vite、DataV 和 ECharts 的校园数据大屏，包含学生、教师、院部、班级和学校概况五个页面。数据通过 SSE 实时更新。

## 本地运行

```bash
pnpm install
pnpm dev
```

生产构建：

```bash
pnpm build
```

## Electron 桌面版

构建完成后先运行网页构建，再生成便携版 EXE：

```bash
pnpm electron:build
```

最终文件会复制到项目根目录：

```text
SmartCampusBigScreen.exe
```

如果 Electron 首次下载较慢，可以在当前终端临时使用国内镜像：

```powershell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
pnpm electron:build
```

桌面版目前没有配置 Windows 代码签名证书，首次运行可能出现 SmartScreen 提示。

## 接口地址

默认接口地址配置在 `src/utils/sse.js`。本地联调时可以在 `.env.local` 中修改：

```dotenv
VITE_API_BASE=http://localhost:3000
```

## 代码格式

项目使用 Prettier 统一格式，提交前可以执行：

```bash
pnpm format
pnpm format:check
```
