# 架构与依赖

## 从文件到屏幕

| 模块 | 职责 |
| --- | --- |
| [app.ts](../src/app.ts)、[index.html](../src/index.html)、[style.css](../src/style.css) | 连接输入事件、检查器与当前标签，处理快捷键、复制和错误提示 |
| [workspace.ts](../src/workspace.ts) | ImageWorkspace 负责标签顺序、同名编号、当前标签、样图和像素预算。ImageTab 保存源图、选中点、视图与调整，提供 Source 和 Result 读数 |
| [background.ts](../src/background.ts) | 展示透明背景的色块和选中标记，处理菜单定位、键盘导航和焦点返回 |
| [thumbnail.ts](../src/thumbnail.ts) | 按像素映射采样缩略图。标签栏使用原始方向，检查器使用当前方向 |
| [tabs.ts](../src/tabs.ts) | TabStrip 按标签生成缩略图和按钮，处理滚动、键盘焦点和无障碍属性 |
| [imports.ts](../src/imports.ts) | ImageImports 将多次打开请求排队，逐个检查文件大小、读取、解码并加入标签，返回成功数、失败数和首个错误 |
| [codec.ts](../src/codec.ts)、[protocol.ts](../src/protocol.ts) | ImageCodec 通过 decode 解码图片，按任务编号匹配请求和回复，管理缓冲区所有权与 Worker 恢复 |
| [worker.ts](../src/worker.ts)、[codec.cpp](../src/core/codec.cpp) | 在 Worker 中调用 libpng、libjpeg-turbo 与 BMP 解码器。通过可转移缓冲区返回 RGBA8 |
| [pixels.ts](../src/pixels.ts) | 从方向算出起点和行列步长。源索引等于 start + x·dx + y·dy。通过查找表统一实现传递函数、曝光和反色 |
| [viewport.ts](../src/viewport.ts) | 用设备像素中心反算源索引，按可见区域生成 Canvas 2D 位图。单独绘制定位标记和 13 × 5 放大区 |
| [desktop.ts](../src/desktop.ts)、[desktop/](../desktop/) | 对接 WebView2、WebKitGTK 或 Electron，处理原生文件选择、拖入、读取和文本复制 |

## 打开与切换图片

浏览器文件和桌面路径均通过 `ImageSource.getFile()` 提供文件信息，轮到该文件才读取。桌面端先查询大小和修改时间，再按该信息读取。一次打开只激活第一张成功加入的图。后续图片在后台加入，单个文件失败会继续处理余下文件。多批之间按到达顺序串行处理。

ImageWorkspace 在更改标签列表前计算保留的 RGBA8 字节数。首张用户图将替换的样图不占用新列表的预算。若加载失败，已有标签和选中点保持不变。关闭当前标签时先选右邻，再选左邻。关闭最后一张用户图时恢复样图。若启动时解码失败，恢复样图时可再次尝试。

每个 ImageTab 持有源像素数组和查看状态。选中点以源像素索引保存，旋转或翻转后按新方向换算显示坐标。平移量相对于视口中心保存。标签栏为每张图保留一张小缩略图。切换时主画布和检查器绑定到新的当前标签，无需复制快照或重新读盘。

## 像素与显示

应用颜色调整时更新 256 项查找表。检查器和画布采样调用同一个像素处理函数。预览合成和通道隔离发生在输出到画布时。读取数值不经过 Canvas 回读，避免 Alpha 为零时 RGB 丢失。缩放只生成视口所需的位图，停止操作后不持续重绘。

解码时将文件缓冲区移交 Worker，返回非预乘 RGBA8 及尺寸和格式。单个请求失败只结束该任务。Worker 崩溃或消息无法反序列化时，所有等待中的任务收到错误，下次请求会创建新 Worker。

8192 × 8192 的一份 RGBA8 数组占用 256 MiB。解码还需要输入文件缓冲区、WASM 内存和宿主传输空间。尺寸上限不代表内存保证。

## 文件边界

主界面用 CSS 的 prefers-color-scheme 切换明暗外观。主题只影响界面，不改变视口图像采样与源像素。布局说明见[界面与窗口](requirements.md#界面与窗口)。

HTML 内嵌样图、字体、CSS、Worker 和标量、SIMD128 两套 WASM。浏览器按能力选择模块，无需 CDN、后端或跨源隔离。图片来自用户的文件选择、拖入和粘贴。没有遥测、自动上传或图片历史。桌面 WebView 与 Electron 可能维护各自的运行时配置和缓存。

桌面应用共用[标题栏](../src/index.html)和[窗口按钮事件](../src/app.ts)。Windows 轻量版通过 WebView2 的非客户区支持把拖动和双击交给系统，保留原生的窗口缩放边缘和最大化工作区。Linux 轻量版由 GTK 处理标题栏手势。Standalone 关闭 Electron 原生窗口框架，使用相同的 CSS 拖动区。右侧按钮不参与拖动。浏览器版不显示这组控件。

Windows 轻量版只复用同版本的窗口。构建脚本将版本号写入窗口类名，避免启动新版时跳回仍在运行的旧版。

轻量版用 [bridge.js](../desktop/bridge.js) 与 [host.hpp](../desktop/host.hpp) 对接。Electron 使用 [preload.cjs](../desktop/preload.cjs) 和 [main.cjs](../desktop/main.cjs)，开启沙箱、上下文隔离并关闭页面 Node 集成。宿主只接受已由原生选择器或拖入授权的文件读取。Linux 轻量版在松开鼠标后才接收拖入的路径。按 Ctrl+V 时，GTK 将系统剪贴板提供的 PNG 分块交给页面解码，文本粘贴仍由 WebKitGTK 处理。调整只作用于内存中的预览和取色结果。

## 构建依赖

| 组件 | 版本及用途 | 来源、校验和许可 |
| --- | --- | --- |
| zlib、libpng、libjpeg-turbo | 1.3.2、1.6.58、3.1.4，静态链接到 WASM | [deps.sh](../scripts/deps.sh) 固定源码地址和 SHA-256，提取各库 LICENSE 与 JPEG 的 README.ijg |
| Emscripten、musl | C++20 编解码器和运行时 | [build.mjs](../scripts/build.mjs) 读取 Ubuntu 包内的许可和 COPYRIGHT |
| nlohmann/json | 轻量版 C++17 消息解析 | 系统开发包，MIT 声明随 json-license.txt 分发 |
| WebView2 SDK | 1.0.4402.50，Windows x64 加载器 | [desktop.py](../scripts/desktop.py) 校验 NuGet 归档，附 WebView2-LICENSE.txt |
| GTK 3、WebKitGTK | Linux 轻量版运行时，优先 4.1，兼容 4.0 的 2.38 以上版本 | 系统提供。[arm-libs.sh](../scripts/arm-libs.sh) 校验交叉链接所用 GLib、GTK、Cairo 包 |
| [resedit](https://www.npmjs.com/package/resedit/v/2.0.3) 和 [pe-library](https://www.npmjs.com/package/pe-library/v/1.0.1) | 2.0.3 和 1.0.1，仅构建时为 Windows Standalone 内层 EXE 写入应用图标 | [standalone.py](../scripts/standalone.py) 校验 npm 归档的 SHA-256，均为 MIT 许可 |
| Electron | 45.8.2，三个 Standalone 目标 | [standalone.py](../scripts/standalone.py) 固定平台哈希，保留 LICENSE 和 LICENSES.chromium.html |

[deb.py](../scripts/deb.py) 检查 ELF 所需 GLIBC 符号版本，上限 2.31。两款 Linux 包安装到同一目录 `/opt/pixel-viewer/`，Standalone 保留经哈希校验的 Electron 沙箱助手。系统依赖和图形界面还需要逐平台运行验证。

## 第三方资源

- 编解码器、桌面宿主、打包和测试脚本基于 [Pixel Compare v0.1.6](https://github.com/ye-hongjiang/pixel-compare/tree/v0.1.6) 开发。两个项目使用独立的应用名、配置目录和桌面入口。复用代码的许可见 [Pixel Compare 的许可与分发说明](https://github.com/ye-hongjiang/pixel-compare#许可与分发)。
- [Cascadia Mono](../assets/fonts/CascadiaMono.woff2) 来自 [Microsoft Cascadia Code v2407.24](https://github.com/microsoft/cascadia-code/releases/tag/v2407.24)，附 [SIL Open Font License 1.1](../assets/fonts/OFL.txt)。界面正文使用系统字体。
- [Instrument Sans](../assets/fonts/instrument/font.css) 用于标题，字体文件取自 design-taste-frontend 2.6 的 switchboard 模板，随附 [SIL Open Font License 1.1](../assets/fonts/instrument/OFL.txt)。内嵌字体的 CSS 文件 SHA-256 为 `ade148bbea3d00d8c15bdd8b944208b93e415c7b360ea2ec4e32ced67510ce83`。构建时将样式和许可写进单文件 HTML。
- [应用图标](../src/brand/favicon.svg)、[功能图标](../src/icons.ts)和[山谷样图](../scripts/sample.cjs)由本项目绘制。运行时不依赖 sharp。
- 在帮助窗口选择 Licenses 可查看 [GPL-3.0-only](../LICENSE) 全文、源码地址和字体、图片库与运行时的许可。浏览器版和桌面版均可离线查看许可。
