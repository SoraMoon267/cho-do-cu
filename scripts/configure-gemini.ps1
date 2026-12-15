$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot ".env"
if (-not (Test-Path -LiteralPath $envPath -PathType Leaf)) {
  throw "File .env not found. Create it from .env.example first."
}

$secureKey = Read-Host "Enter Gemini API key (input is hidden)" -AsSecureString
$keyPointer = [IntPtr]::Zero
$apiKey = $null

try {
  $keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
  $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
  if ($apiKey -notmatch '^[A-Za-z0-9._-]{20,256}$') {
    throw "API key is invalid or contains unsupported characters; .env was not changed. Copy the key directly from Google AI Studio and retry."
  }

  $lines = @([System.IO.File]::ReadAllLines($envPath))
  $keyLines = @($lines | Where-Object { $_ -match '^\s*GEMINI_API_KEY\s*=' })
  if ($keyLines.Count -gt 1) {
    throw "Multiple GEMINI_API_KEY entries found in .env. Keep one entry and retry."
  }

  if ($keyLines.Count -eq 1) {
    for ($index = 0; $index -lt $lines.Count; $index++) {
      if ($lines[$index] -match '^\s*GEMINI_API_KEY\s*=') {
        $lines[$index] = "GEMINI_API_KEY=$apiKey"
        break
      }
    }
  } else {
    $lines += "GEMINI_API_KEY=$apiKey"
  }

  [System.IO.File]::WriteAllLines($envPath, $lines, [System.Text.UTF8Encoding]::new($false))
  Write-Output "Gemini API key saved to .env; the key was not printed."
  Write-Output "Restart the backend to load the new configuration."
} finally {
  if ($keyPointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer)
  }
  if ($secureKey) { $secureKey.Dispose() }
  $apiKey = $null
}
