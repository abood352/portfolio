# Builds public/models/studio.glb from tools/blender/build_studio.py.
# The Microsoft Store build of Blender only exposes blender-launcher.exe, which
# starts Blender detached, so this script waits for the log file the build writes.
param(
  [string]$Script = "build_studio.py",
  [string]$Out = "studio.glb",
  [int]$TimeoutSeconds = 300,
  # Also render preview JPEGs into this folder (optional)
  [string]$PreviewDir = ""
)

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$py = Join-Path $PSScriptRoot $Script
$glb = Join-Path $root "public\models\$Out"
$log = Join-Path $PSScriptRoot ("build-" + [guid]::NewGuid().ToString("N").Substring(0, 8) + ".log")

$launcher = Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps\blender-launcher.exe"
$blender = Get-Command blender -ErrorAction SilentlyContinue
$exe = if ($blender) { $blender.Source } elseif (Test-Path $launcher) { $launcher } else { $null }
if (-not $exe) { Write-Output "Blender not found"; exit 1 }

$blenderArgs = @("-b", "--factory-startup", "--python", "`"$py`"", "--", "`"$glb`"", "`"$log`"")
if ($PreviewDir) { $blenderArgs += "`"$PreviewDir`"" }
Start-Process -FilePath $exe -ArgumentList $blenderArgs -WindowStyle Hidden | Out-Null

$waited = 0
while (-not (Test-Path -LiteralPath $log) -and $waited -lt $TimeoutSeconds) { Start-Sleep -Seconds 2; $waited += 2 }
if (-not (Test-Path -LiteralPath $log)) { Write-Output "Timed out after $waited s without a log"; exit 1 }

Get-Content -LiteralPath $log -Encoding utf8
if (-not (Select-String -LiteralPath $log -Pattern '^STATUS OK$' -Quiet)) { exit 1 }
if (Test-Path -LiteralPath $glb) { Write-Output ("GLB size: {0:N0} bytes" -f (Get-Item -LiteralPath $glb).Length) }
