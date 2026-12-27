<p align="center">
  <img src="src/brand/mark-128.png" width="96" height="96" alt="Pixel Viewer 薄荷猫">
</p>

<h1 align="center">Pixel Viewer</h1>

<p align="center">
  Pixel Viewer 是一款面向图形开发与 GPU 调试的本地图片查看器。<br>
  在多个标签间切换图片，用最近邻缩放看清像素边缘，逐点读取原始 RGBA 值。
</p>

<p align="center">
  <strong><a href="https://ye-hongjiang.github.io/pixel-viewer/">在线使用 Pixel Viewer</a></strong> ·
  <a href="#安装与使用">安装与使用</a> ·
  <a href="#许可与分发">许可与分发</a>
</p>

![Pixel Viewer 桌面版以深色主题显示山谷图，右侧从上到下依次是图片信息、像素检查器和调整工具](docs/images/pixel-viewer.png)

单击锁定一个像素，再点选 **Pixel Inspector** 中的颜色值即可复制。切换到 **RGB**，还能看到完全透明的像素中保留的颜色。

![浅色主题下将瞭望塔放大 24 倍，右下角显示锁定的坐标 X 247、Y 82，检查器显示该像素的颜色值](docs/images/zoom.png)

<!-- downloads:start -->
## 安装与使用

当前版本 [v0.1.0](https://github.com/ye-hongjiang/pixel-viewer/releases/tag/v0.1.0)

**浏览器版**　[下载单文件 HTML · 1.56 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/PixelViewer-0.1.0.html)，用浏览器打开即可离线使用。

**桌面版**　推荐使用 **Standalone** 版，无需另装运行环境。轻量版体积更小，使用系统提供的运行环境。

| 平台 | Standalone · 自带运行时 | 轻量版 · 使用系统运行时 |
| --- | --- | --- |
| Windows x64 | [独立 EXE · 158.83 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/PixelViewer-0.1.0-windows-x64-standalone.exe) | [轻量 EXE · 1.34 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/PixelViewer-0.1.0-windows-x64.exe) |
| Linux x64 (amd64) | [独立 DEB · 103.83 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/pixel-viewer-standalone_0.1.0_amd64.deb) | [轻量 DEB · 0.59 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/pixel-viewer_0.1.0_amd64.deb) |
| Linux ARM64 | [独立 DEB · 98.46 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/pixel-viewer-standalone_0.1.0_arm64.deb) | [轻量 DEB · 0.59 MB](https://github.com/ye-hongjiang/pixel-viewer/releases/download/v0.1.0/pixel-viewer_0.1.0_arm64.deb) |

- **Windows x64**　双击 EXE 即可运行。轻量版需要 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
- **Ubuntu**　选择与系统架构匹配的 DEB（amd64 或 ARM64），双击安装后从应用菜单打开。轻量版需要 WebKitGTK。两种 DEB 共用一个 Pixel Viewer 入口，退出应用后可覆盖安装另一款。

将一张或多张 PNG、JPEG 或 BMP 图片拖入窗口。用滚轮缩放，拖动画面平移，按空格键让整张图片重新适应窗口。
<!-- downloads:end -->

## 许可与分发

Pixel Viewer 采用 [GNU 通用公共许可证第 3 版](LICENSE)（GPL-3.0-only）。你可以按许可证条款使用、修改和再分发本软件。本软件不提供任何担保。

薄荷猫图标、功能图标和示例图均由本项目绘制。部分代码基于 [Pixel Compare](https://github.com/ye-hongjiang/pixel-compare) 开发。字体和其他第三方组件遵循[各自的许可证](docs/architecture.md#第三方资源)。
