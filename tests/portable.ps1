# Run the portable download in isolation and close only its own GUI.
param([switch]$Standalone)
$ErrorActionPreference = 'Stop'
# Compare Windows' default file icon with the generated application artwork.
Add-Type -AssemblyName System.Drawing
function Assert-PixelViewerIcon([string]$Path) {
    $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($Path)
    if (-not $icon) { throw "No icon in $Path" }
    $actual = $icon.ToBitmap()
    $size = $actual.Width
    $expected = [System.Drawing.Bitmap]::new((Resolve-Path "src/brand/mark-$size.png").Path)
    try {
        for ($y = 0; $y -lt $size; $y++) {
            for ($x = 0; $x -lt $size; $x++) {
                if ($actual.GetPixel($x, $y).ToArgb() -ne $expected.GetPixel($x, $y).ToArgb()) {
                    throw "Unexpected application icon in $Path at ($x, $y)"
                }
            }
        }
        Write-Output "Windows file icon matches mark-$size.png"
    } finally {
        $expected.Dispose()
        $actual.Dispose()
        $icon.Dispose()
    }
}

New-Item -ItemType Directory -Force -Path '.build' | Out-Null
$root = Join-Path (Resolve-Path '.build').Path ('portable-' + [guid]::NewGuid())
$download = Join-Path $root 'Download 文件夹'
# NSIS may inherit a Windows 8.3 path. Chromium keeps the tilde in file URLs.
$temp = Join-Path $root 'TEMP~1'
New-Item -ItemType Directory -Path $download, $temp | Out-Null
$exe = Join-Path $download 'PixelViewer.exe'
$probe = Join-Path $root 'WebViewVisibility.exe'
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo "/out:$probe" "$PSScriptRoot\WebViewVisibility.cs"
if ($LASTEXITCODE -ne 0) { throw 'Could not build the WebView visibility check' }
$version = (Get-Content -Raw -LiteralPath 'desktop/package.json' | ConvertFrom-Json).version
$suffix = if ($Standalone) { '-standalone' } else { '' }
$built = (Resolve-Path "dist/PixelViewer-$version-windows-x64$suffix.exe").Path
Assert-PixelViewerIcon $built
Copy-Item -LiteralPath $built -Destination $exe
$launch = [Diagnostics.ProcessStartInfo]::new($exe)
$launch.UseShellExecute = $false
$launch.WorkingDirectory = $download
$launch.EnvironmentVariables['TEMP'] = $temp
$launch.EnvironmentVariables['TMP'] = $temp
$launch.EnvironmentVariables['APPDATA'] = $root
if ($Standalone) {
    $launch.EnvironmentVariables['WEBVIEW2_BROWSER_EXECUTABLE_FOLDER'] = Join-Path $root 'absent'
}
$launcher = [Diagnostics.Process]::Start($launch)
$limit = [datetime]::UtcNow.AddSeconds(90)
do {
    Start-Sleep -Milliseconds 250
    if ($launcher.HasExited) { throw "Launcher exited early ($($launcher.ExitCode))" }
    $gui = Get-Process -Name PixelViewer -ErrorAction SilentlyContinue |
        Where-Object { $_.MainWindowHandle -ne 0 -and $_.Path -and $_.Path.StartsWith("$temp\", [StringComparison]::OrdinalIgnoreCase) } |
        Select-Object -First 1
} until ($gui -or [datetime]::UtcNow -gt $limit)
if (-not $gui) { throw 'Portable GUI did not appear' }
$runtime = Split-Path -Parent $gui.Path
Write-Output "Portable GUI opened in $([math]::Round((Get-Date).Subtract($launcher.StartTime).TotalSeconds, 1)) s"
if ($Standalone) {
    $visible = (Test-Path "$runtime/resources/app/main.cjs") -and !(Test-Path "$runtime/WebView2Loader.dll")
    $unpacked = Join-Path $root 'STANDA~1'
    Copy-Item -LiteralPath $runtime -Destination $unpacked -Recurse
} else {
    $unpacked = $root
    Copy-Item -LiteralPath $gui.Path -Destination $unpacked
    & $probe $gui.MainWindowHandle.ToInt64()
    $visible = $LASTEXITCODE -eq 0
}
if (-not $gui.CloseMainWindow()) { throw 'Could not close portable GUI' }
if (-not $launcher.WaitForExit(30000) -or $launcher.ExitCode -ne 0) { throw "Launcher failed to exit normally ($($launcher.ExitCode))" }
if (Test-Path -LiteralPath $runtime) { throw 'Temporary runtime was not cleaned up' }
if (@(Get-ChildItem -LiteralPath $download -Force).Count -ne 1) { throw 'Unexpected files beside portable EXE' }
Remove-Item -LiteralPath $exe
if (-not $visible) { throw 'Portable GUI did not show a full-window WebView' }
Assert-PixelViewerIcon (Join-Path $unpacked 'PixelViewer.exe')
Write-Output 'Single download and temporary runtime cleanup OK'
if ($Standalone) {
    node tests/desktop.cjs (Join-Path $unpacked 'PixelViewer.exe')
    if ($LASTEXITCODE) { throw 'Standalone desktop checks failed' }
}
