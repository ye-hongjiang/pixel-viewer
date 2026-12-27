# 构建、部署与测试

## 开发环境

从源码根目录运行命令。跨平台构建使用 amd64 Linux、Bash、Git 和 Docker。Windows 可使用 WSL 2，确保容器服务可用，仓库脚本使用 LF。构建需要访问 Ubuntu 软件仓库和依赖下载站点，应用运行时可离线。

```bash
bash scripts/package.sh web
bash scripts/package.sh all
```

第一条用于快速迭代，第二条会从 HTML 开始完整构建。构建器使用 Ubuntu 24.04 编译 WASM 和 Windows 程序，Ubuntu 20.04 编译 Linux 轻量版，避免提高 glibc 基线。

| 目标 | dist 产物 |
| --- | --- |
| web | 单文件 PixelViewer-版本.html |
| win32-x64 | HTML 和 Windows 轻量版 EXE |
| linux-x64、linux-arm64 | HTML 和指定架构的轻量版 DEB |
| standalone | HTML 和三个带运行时的安装包 |
| all | 七个文件和 SHA256SUMS |

构建缓存放在 `.build/`。可以预存 `.build/sources/{zlib,libpng,jpeg}.tar.gz`、`.build/sources/webview2.zip`、`.build/desktop/electron-v版本-平台.zip`、`.build/desktop/resedit-2.0.3.tgz` 和 `.build/desktop/pe-library-1.0.1.tgz`，脚本会核对 SHA-256。Windows 中间 ZIP 仅用于测试。

在 Ubuntu 24.04 上直接构建 HTML 也可以运行以下命令。

```bash
sudo apt update
sudo apt install ca-certificates curl emscripten nodejs node-typescript esbuild cmake make ninja-build xz-utils python3
bash scripts/build.sh
```

[core.sh](../scripts/core.sh) 将 Binaryen 限制为单线程。仅修改界面时，保留同一环境内的 .build 目录，重新执行 build.sh 的两条 tsc 命令与 `node scripts/build.mjs`。HTML 可双击或放到静态服务器。直接打开 src/index.html 不会加载内嵌资源。

## 日常验证

浏览器测试使用 Node.js 24。可通过 CHROME_PATH 指定本机 Chromium 系浏览器，或使用 Playwright 提供的浏览器。

```bash
npm install --no-save --package-lock=false playwright@1.62.1 sharp@0.35.5
npx playwright install chromium
node tests/smoke.cjs
node tests/codec.cjs
tsc --strict --target es2020 --lib es2020 --module commonjs --outDir .build/test src/workspace.ts src/imports.ts
node tests/workspace.cjs
node tests/browser.cjs
node tests/tabs.cjs
node tests/ui.cjs
python3 -B tests/bundles.py
python3 -B tests/release.py
```

- workspace 只依赖 ES2020，先用构建环境的 tsc 生成测试文件。用小容量预算验证样图替换、超限拒绝、关闭和打开顺序。codec 用 Worker 替身检查乱序回复、缓冲区转移、任务隔离和崩溃重试。
- smoke 覆盖八种方向、单行单列和 sRGB 字节边界。browser 检查离线与 HTTP、高 DPI、透明 RGB、三种复制格式、非整数缩放、八种方向的状态文字和缩略图、通道预览、调整后的 RGBA 读数及错误恢复。剪贴板写入在浏览器测试中用替身记录。tabs 验证多选、同名文件、批量失败、切换后画面和方向状态一致、跨标签读数、拖入、粘贴、小窗溢出、键盘焦点与启动失败后的样图恢复。
- ui 检查键盘 Tab 移动焦点不改变读数、输入撤销、帮助焦点返回、主题切换前后的画布一致性、底部检查器跳转和放大字号后的布局。测试使用 Chromium 的字体设置接口。
- Python 测试使用 3.10 以上版本。打包测试依赖已构建的 HTML。发布测试使用临时文件和模拟的远端响应。
- 修改应用图标或样图后分别运行 `node scripts/icons.cjs` 和 `node scripts/sample.cjs`，重新构建 HTML。
- 在 Windows PowerShell 中运行 `./tests/portable.ps1` 和 `./tests/portable.ps1 -Standalone` 检查外层和内层 EXE 的文件图标、独立启动和临时目录清理。同版本的 Windows 轻量版会复用已有窗口，测试前应保存工作并退出该版本。其他版本可保持打开。独立版还使用模拟选择器验证批量打开和标签切换。轻量版可解压中间 ZIP，运行 `node tests/desktop.cjs <解压后的可执行文件路径>`。
- 桌面测试会检查标题栏、当前文件名和最大化与还原按钮。给 `node tests/desktop.cjs <解压后的可执行文件路径>` 追加 `--screenshots` 可从桌面版更新 README 中的深浅色截图和需求文档中的标题栏、方向示意图。Windows 轻量版便携包测试会检查普通窗口中 WebView 是否贴齐窗口上沿。手动切换深浅主题时，检查标题栏与外框之间没有异色横线，并验证拖动、双击、上沿和两角缩放、最大化避让任务栏、最小化和关闭。
- Linux 使用同架构、已安装对应运行时依赖以及 Xvfb、xauth、Openbox、xdotool、dbus-x11、python3-gi、gir1.2-gtk-3.0 的 Ubuntu 测试镜像。运行 `bash tests/ubuntu.sh <DEB路径> <镜像名>`，在断网的临时容器中检查安装、启动、取色、取消拖入、粘贴图片、切换标签、锁定、变换、标题栏拖动、双击、窗口按钮及退出。容器内的沙箱调整仅用于测试。真实安装还需验证 APT 依赖解析。
- 使用同时满足两种运行时依赖的镜像时，可在镜像名后追加同架构、同版本的另一款 DEB，例如 `bash tests/ubuntu.sh dist/pixel-viewer_*_amd64.deb "$IMAGE" dist/pixel-viewer-standalone_*_amd64.deb`。脚本通过 APT 按轻量版 → Standalone → 轻量版的顺序换装，逐次检查唯一菜单入口、运行时文件和界面行为，最后卸载并检查清理结果。

## 逐包功能验收

正式发布前，对本次七个文件分别执行适用检查，记录系统、架构、运行时和失败项。Linux 目标为 Ubuntu 20.04、22.04、24.04 和 26.04 LTS，ARM64 可使用全系统仿真。架构或包内容检查不能代替启动。

1. 离线启动，核对样图、标题、图标和帮助。用真实选择器和拖入批量打开文件，粘贴新增标签。切换和关闭标签，核对每张图的坐标、方向、网格和取色。验证错误文件不会替换原图。
2. 按[可复核的用例](requirements.md#可复核的用例)核对原图、透明值、通道、剪贴板和转换。测试锁定、拖动、网格、键盘、缩放、坐标定位与重置。
3. 应用变换、复制像素值，检查源文件未变。验证小窗、高 DPI、最大化、退出与重启。检查轻量版缺失运行时的行为，以及 Standalone 无系统 WebView 时的启动。Windows 轻量版在独立测试桌面模拟缺少 WebView2，等待 35 秒确认只出现一条安装或修复提示，关闭提示后进程应退出。
4. 验证实际下载文件的哈希、安装依赖与卸载。漏测或失败时保留本地实验版，暂停公开发布。

## 版本与发布

版本号统一修改 [desktop/package.json](../desktop/package.json)。每次更新源文件后重新构建对应产物。首次发布前，运行 `python3 -B scripts/release.py source` 生成面向用户的安装与使用说明。该命令不依赖构建产物。已发布版本的首页保留现有下载链接，直到准备下一次发布。

完整打包后，在源码根目录运行以下命令检查本地产物。

```bash
python3 -B scripts/release.py local
(cd dist && sha256sum -c SHA256SUMS)
```

本地下载表写入 `.build/downloads.md`，校验清单写入 `dist/SHA256SUMS`。两者都由 Git 忽略，运行 `local` 不会修改 README。

正式发布前确认代码和资源许可、仓库归属、脚本中的 REPO 和逐包验收记录。运行 `python3 -B scripts/release.py prepare` 生成正式下载表和校验清单，并移除已识别的旧版本文件。用 `python3 -B scripts/release.py check` 复核。只有在已获得发布授权、工作区干净且 HEAD 与远端 main 一致时才执行 publish。该操作会创建草稿、上传并核对附件，最后公开 Release。

## 在线版

[在线使用 Pixel Viewer](https://ye-hongjiang.github.io/pixel-viewer/)。浏览器加载页面后，图片在本机解码和处理。需要完全离线使用时，可下载 Release 中的单文件 HTML。

[Pages 工作流](../.github/workflows/pages.yml)在正式 Release 发布后运行。它读取 GitHub 标记为 Latest 的版本，下载对应的 `PixelViewer-版本.html`，核对 GitHub 记录的 SHA-256，再以 `index.html` 原样部署。草稿、预发布版和普通代码推送不会触发部署。下载或校验失败时，线上保留上一版。

在仓库 Settings → Pages 选择 GitHub Actions。部署环境 `github-pages` 允许分支 `main` 与标签 `v*.*.*`。首次上线或需要重新同步时，在 Actions → Publish Pixel Viewer to GitHub Pages 中选择 Run workflow，在 `main` 上运行即可，无需重新发布 Release。

部署完成后，可在源码根目录核对线上文件与当前发布包是否一致。

```bash
mkdir -p .local-tests
curl -fsSL https://ye-hongjiang.github.io/pixel-viewer/ -o .local-tests/pages.html
html=$(node -p "require('./scripts/web-path.cjs')")
cmp .local-tests/pages.html "$html"
```
