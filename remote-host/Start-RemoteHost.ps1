param(
  [Parameter(Mandatory = $true)][string]$ServerUrl,
  [Parameter(Mandatory = $true)][ValidatePattern('^\d{8}$')][string]$PairCode
)

$ErrorActionPreference = 'Stop'
$ServerUrl = $ServerUrl.TrimEnd('/')
if ($ServerUrl -notmatch '^https?://') { throw 'ServerUrl phải bắt đầu bằng http:// hoặc https://.' }

Write-Host 'PlayCloud Remote Host' -ForegroundColor Cyan
Write-Host "Máy chủ: $ServerUrl"
Write-Host "Mã ghép nối: $PairCode"
Write-Host 'Chỉ tiếp tục nếu chính bạn vừa yêu cầu kết nối từ website PlayCloud.' -ForegroundColor Yellow
$answer = Read-Host 'Cho phép chia sẻ màn hình và điều khiển chuột/bàn phím? Nhập YES để đồng ý'
if ($answer -cne 'YES') { Write-Host 'Đã từ chối kết nối.'; exit 0 }

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
$source = @'
using System;
using System.Runtime.InteropServices;
public static class PlayCloudInput {
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public MOUSEKEYBDHARDWAREINPUT U; }
  [StructLayout(LayoutKind.Explicit)] public struct MOUSEKEYBDHARDWAREINPUT { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
  public static void Mouse(int x, int y, uint flags) { var i = new INPUT[1]; i[0].type=0; i[0].U.mi.dx=x; i[0].U.mi.dy=y; i[0].U.mi.dwFlags=flags; SendInput(1,i,Marshal.SizeOf(typeof(INPUT))); }
  public static void Key(ushort vk) { var a=new INPUT[2]; a[0].type=1; a[0].U.ki.wVk=vk; a[1].type=1; a[1].U.ki.wVk=vk; a[1].U.ki.dwFlags=2; SendInput(2,a,Marshal.SizeOf(typeof(INPUT))); }
}
'@
Add-Type -TypeDefinition $source

function Send-Command($command) {
  $width = [PlayCloudInput]::GetSystemMetrics(0)
  $height = [PlayCloudInput]::GetSystemMetrics(1)
  if ($command.type -in @('move','click')) {
    $x = [int]([Math]::Max(0,[Math]::Min(65535,$command.x * 65535)))
    $y = [int]([Math]::Max(0,[Math]::Min(65535,$command.y * 65535)))
    [PlayCloudInput]::Mouse($x,$y,0x8000 -bor 0x0001)
    if ($command.type -eq 'click') {
      $down = if ($command.button -eq 'right') { 0x0008 } else { 0x0002 }
      $up = if ($command.button -eq 'right') { 0x0010 } else { 0x0004 }
      [PlayCloudInput]::Mouse($x,$y,0x8000 -bor 0x0001 -bor $down)
      [PlayCloudInput]::Mouse($x,$y,0x8000 -bor 0x0001 -bor $up)
    }
    return
  }
  $key = [string]$command.key
  $special = @{ ENTER=13; BACKSPACE=8; TAB=9; ESCAPE=27; SPACE=32; ARROWUP=38; ARROWDOWN=40; ARROWLEFT=37; ARROWRIGHT=39; DELETE=46 }
  if ($special.ContainsKey($key)) { $vk = $special[$key] }
  elseif ($key -match '^[A-Z0-9]$') { $vk = [int][char]$key }
  else { return }
  [PlayCloudInput]::Key([uint16]$vk)
}

$connectBody = @{ code = $PairCode; hostName = $env:COMPUTERNAME; approved = $true } | ConvertTo-Json -Compress
$connection = Invoke-RestMethod -Method Post -Uri "$ServerUrl/api/remote/host/connect" -ContentType 'application/json' -Body $connectBody
$headers = @{ Authorization = "Bearer $($connection.hostToken)" }
Write-Host 'Đã kết nối. Nhấn Ctrl+C để ngắt bất cứ lúc nào.' -ForegroundColor Green

try {
  while ($true) {
    $commands = Invoke-RestMethod -Method Get -Uri "$ServerUrl/api/remote/host/commands" -Headers $headers -TimeoutSec 8
    if (-not $commands.active) { break }
    foreach ($command in $commands.commands) { Send-Command $command }

    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $sourceBitmap = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
    $sourceGraphics = [System.Drawing.Graphics]::FromImage($sourceBitmap)
    $sourceGraphics.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $sourceBitmap.Size)
    $scale = [Math]::Min(1.0, [Math]::Min(1600.0 / $bounds.Width, 900.0 / $bounds.Height))
    $frameWidth = [Math]::Max(1, [int]($bounds.Width * $scale))
    $frameHeight = [Math]::Max(1, [int]($bounds.Height * $scale))
    $bitmap = New-Object System.Drawing.Bitmap($frameWidth, $frameHeight)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.DrawImage($sourceBitmap, 0, 0, $frameWidth, $frameHeight)
    $stream = New-Object System.IO.MemoryStream
    $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Jpeg)
    $frame = 'data:image/jpeg;base64,' + [Convert]::ToBase64String($stream.ToArray())
    $graphics.Dispose(); $bitmap.Dispose(); $sourceGraphics.Dispose(); $sourceBitmap.Dispose(); $stream.Dispose()
    $payload = @{ frame = $frame } | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri "$ServerUrl/api/remote/host/frame" -Headers $headers -ContentType 'application/json' -Body $payload -TimeoutSec 8 | Out-Null
    Start-Sleep -Milliseconds 250
  }
} catch {
  Write-Host "Kết nối đã dừng: $($_.Exception.Message)" -ForegroundColor Yellow
} finally {
  Write-Host 'Phiên điều khiển đã ngắt.' -ForegroundColor Yellow
}
