"""Prepare versioned downloads and publish a verified GitHub release."""
import argparse
import json
import re
import subprocess

from bundle import ROOT, MAX_DOWNLOAD, artifact_names
from desktop import digest

REPO = 'ye-hongjiang/pixel-viewer'
RELEASES = f'https://github.com/{REPO}/releases'
WEBVIEW2 = 'https://developer.microsoft.com/microsoft-edge/webview2/'
SUMS = 'SHA256SUMS'
START = '<!-- downloads:start -->'
END = '<!-- downloads:end -->'


def download_links(version, root, *, local=False):
    files = artifact_names(version)
    url = '../dist' if local else f'{RELEASES}/download/v{version}'

    def link(label, key):
        size = (root / 'dist' / files[key]).stat().st_size / 1_000_000
        return f'[{label} · {size:.2f} MB]({url}/{files[key]})'

    table = f"""| 平台 | Standalone · 自带运行时 | 轻量版 · 使用系统运行时 |
| --- | --- | --- |
| Windows x64 | {link('独立 EXE', 'standalone-win32-x64')} | {link('轻量 EXE', 'win32-x64')} |
| Linux x64 (amd64) | {link('独立 DEB', 'standalone-amd64')} | {link('轻量 DEB', 'deb-amd64')} |
| Linux ARM64 | {link('独立 DEB', 'standalone-arm64')} | {link('轻量 DEB', 'deb-arm64')} |"""
    return link('下载单文件 HTML', 'web'), table


def ubuntu_install(version):
    return f"""```bash
sudo apt update
sudo apt install ./pixel-viewer_{version}_$(dpkg --print-architecture).deb
```

两种 DEB 共用包名 `pixel-viewer` 和同一个 Pixel Viewer 菜单入口。同版本切换时，请先退出应用，再用 `sudo apt install --reinstall ./文件名.deb` 覆盖安装所选的 DEB。"""


def guide(version, root):
    html, table = download_links(version, root)
    return f"""## v{version}

Pixel Viewer 提供单文件 HTML 和桌面应用两种使用方式。

[对应源码](https://github.com/{REPO}/tree/v{version}) · [GPL-3.0-only](https://github.com/{REPO}/blob/v{version}/LICENSE) · [SHA-256 校验清单]({RELEASES}/download/v{version}/{SUMS})

### 1. 单文件 HTML

下载后用浏览器打开即可，支持离线使用。

{html}

### 2. 桌面应用（GUI）

- **Standalone 版**内置 Electron 桌面运行时，无需另装 WebView2 或 WebKitGTK。Windows 双击 EXE 即可运行，Ubuntu 安装 DEB 后即可使用。
- **轻量版**使用 Windows 的 WebView2 或 Linux 的 WebKitGTK，下载包更小。

{table}

### 轻量版依赖与安装

**Windows x64 需要 WebView2 Runtime**。如果尚未安装，请前往[微软 WebView2 下载页]({WEBVIEW2})，在 **Evergreen Standalone Installer** 下选择 **x64**。安装完成后，双击轻量版 EXE 即可运行。

**Ubuntu 需要 GTK 3 和 WebKitGTK**。下载对应架构的轻量版 DEB，在下载目录运行以下命令，APT 会自动安装缺失的依赖。

{ubuntu_install(version)}

如需预先安装 WebKitGTK，先运行 `sudo apt update`，再按 Ubuntu 版本选择对应命令。

| Ubuntu 版本 | 安装 WebKitGTK |
| --- | --- |
| 22.04、24.04、26.04 LTS | `sudo apt install libwebkit2gtk-4.1-0` |
| 20.04 LTS | `sudo apt install libwebkit2gtk-4.0-37`，需要 2.38 或更高版本 |"""


def installation(version, root, mode):
    if mode == 'source':
        status = f'v{version} 尚未提供下载。发布后可在 [GitHub Releases]({RELEASES}) 获取浏览器版和桌面版。'
        browser = '用浏览器打开单文件 HTML，即可离线使用。'
        table = ""
    else:
        local = mode == 'local'
        status = f'本地测试版 v{version}' if local else f'当前版本 [v{version}]({RELEASES}/tag/v{version})'
        html, platforms = download_links(version, root, local=local)
        browser = f'{html}，用浏览器打开即可离线使用。'
        table = f'\n\n{platforms}'
    return f"""## 安装与使用

{status}

**浏览器版**　{browser}

**桌面版**　推荐使用 **Standalone** 版，无需另装运行环境。轻量版体积更小，使用系统提供的运行环境。{table}

- **Windows x64**　双击 EXE 即可运行。轻量版需要 [WebView2 Runtime]({WEBVIEW2})。
- **Ubuntu**　选择与系统架构匹配的 DEB（amd64 或 ARM64），双击安装后从应用菜单打开。轻量版需要 WebKitGTK。两种 DEB 共用一个 Pixel Viewer 入口，退出应用后可覆盖安装另一款。

将一张或多张 PNG、JPEG 或 BMP 图片拖入窗口。用滚轮缩放，拖动画面平移，按空格键让整张图片重新适应窗口。"""


def remove_old_downloads(dist, version):
    if dist.resolve() != dist.parent.resolve() / 'dist':
        raise ValueError('Refusing to clean a redirected dist directory')
    current = tuple(map(int, version.split('.')))
    for path in dist.iterdir():
        match = re.match(r'(?:PixelViewer-|pixel-viewer(?:-standalone)?_)([0-9]+\.[0-9]+\.[0-9]+)', path.name)
        if not match or path.is_symlink() or not path.is_file():
            continue
        previous = tuple(map(int, match[1].split('.')))
        if previous >= current:
            continue
        old = '.'.join(map(str, previous))
        names = set(artifact_names(old).values())
        names.update(f'PixelViewer-{old}-linux-{cpu}.zip' for cpu in ('x64', 'arm64'))
        if path.name in names:
            path.unlink()


def update_readme(root, version, action):
    readme = root / 'README.md'
    original = readme.read_text(encoding='utf8')
    if original.count(START) != 1 or original.count(END) != 1 or original.index(START) > original.index(END):
        raise ValueError('Expected one README downloads block')
    before, after = original.split(START)[0], original.split(END)[1]
    updated = before + START + '\n' + installation(version, root, action) + '\n' + END + after
    if updated != original:
        if action not in ('source', 'prepare'):
            raise ValueError('README downloads are stale')
        readme.write_text(updated, encoding='utf8', newline='\n')


def prepare(root, action):
    version = json.loads((root / 'desktop/package.json').read_bytes())['version']
    if action == 'source':
        update_readme(root, version, action)
        return version, {}
    dist = root / 'dist'
    hashes = {}
    for key, name in artifact_names(version).items():
        path = dist / name
        if not path.is_file() or not path.stat().st_size:
            raise ValueError(f'Missing or empty file: {name}')
        if not key.startswith('standalone-') and key != 'web' and path.stat().st_size >= MAX_DOWNLOAD:
            raise ValueError(f'{name} must be smaller than 30 MB')
        hashes[name] = digest(path)
    manifest = dist / SUMS
    content = ''.join(f'{value}  {name}\n' for name, value in hashes.items()).encode()
    if action == 'local':
        preview = root / '.build' / 'downloads.md'
        preview.parent.mkdir(exist_ok=True)
        preview.write_text(installation(version, root, action) + '\n', encoding='utf8', newline='\n')
    elif action != 'checksums':
        update_readme(root, version, action)
    if action in ('prepare', 'local', 'checksums'):
        manifest.write_bytes(content)
    if manifest.read_bytes() != content:
        raise ValueError('SHA256SUMS does not match the release files')
    hashes[SUMS] = digest(manifest)
    if action == 'prepare':
        remove_old_downloads(dist, version)
    return version, hashes


def verify_assets(release, tag, hashes):
    assets = release['assets']
    actual = {a['name']: a.get('digest') for a in assets if a['state'] == 'uploaded'}
    if (release['tag_name'] != tag or len(assets) != len(hashes)
            or actual != {name: 'sha256:' + value for name, value in hashes.items()}):
        raise ValueError('Remote release files or checksums do not match')


def publish(version, hashes):
    def run(*args):
        return subprocess.check_output(args, cwd=ROOT, encoding='utf8').strip()

    def api(path, *args):
        return json.loads(run('gh', 'api', '--hostname', 'github.com', f'repos/{REPO}/{path}', *args))

    tag = 'v' + version
    head = run('git', 'rev-parse', 'HEAD')
    if run('git', 'status', '--porcelain') or api('branches/main')['commit']['sha'] != head:
        raise ValueError('Publish from a clean checkout matching GitHub main')
    # Do not reuse a tag or overwrite an existing release. Failed uploads stay drafts.
    refs = api('git/matching-refs/tags/' + tag)
    if any(ref['ref'] == 'refs/tags/' + tag for ref in refs):
        raise ValueError(f'Tag {tag} already exists')
    repo = 'github.com/' + REPO
    created = api('releases', '--method', 'POST', '-f', 'tag_name=' + tag,
                  '-f', 'target_commitish=' + head, '-f', 'name=Pixel Viewer ' + version,
                  '-F', 'draft=true', '-f', 'body=' + guide(version, ROOT))
    path = 'releases/' + str(created['id'])
    run('gh', 'release', 'upload', tag, '--repo', repo, *[str(ROOT / 'dist' / name) for name in hashes])
    draft = api(path)
    if not draft['draft'] or draft['target_commitish'] != head:
        raise ValueError('Unexpected release target')
    verify_assets(draft, tag, hashes)
    # A draft may lose its unpublished tag when PATCH omits the tag name.
    result = api(path, '--method', 'PATCH', '-f', 'tag_name=' + tag, '-f', 'target_commitish=' + head,
                 '-F', 'draft=false', '-f', 'make_latest=true')
    if result['draft'] or result['target_commitish'] != head:
        raise ValueError('Unexpected published release target')
    verify_assets(result, tag, hashes)
    print(result['html_url'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['source', 'local', 'checksums', 'prepare', 'check', 'publish'])
    action = parser.parse_args().action
    version, hashes = prepare(ROOT, action)
    if action == 'source':
        print(f'Pixel Viewer {version} - user guide')
    else:
        print(f'Pixel Viewer {version} - {len(hashes) - 1} files + {SUMS}')
        if action == 'local':
            print('.build/downloads.md')
    if action == 'publish':
        publish(version, hashes)
