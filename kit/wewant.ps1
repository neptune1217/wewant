<#
  위원트 설치 꾸러미 — 설치·시작·종료·백업 (설치.bat 등이 이 파일을 부른다)
  직접 실행: powershell -NoProfile -ExecutionPolicy Bypass -File .\wewant.ps1 install
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("install", "start", "stop", "backup")][string]$Action,
  [switch]$NoPause,
  [switch]$NoBrowser
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$Host.UI.RawUI.WindowTitle = "위원트 - $Action"

function Say($msg, $color = "Gray") { Write-Host $msg -ForegroundColor $color }
function Done($code) {
  if (-not $NoPause) { Read-Host "`nEnter를 누르면 창이 닫힙니다" | Out-Null }
  exit $code
}
function Run([string[]]$argv) {
  & docker @argv
  if ($LASTEXITCODE -ne 0) { throw "docker $($argv -join ' ') 실패 (코드 $LASTEXITCODE)" }
}
function AppPort {
  $line = Get-Content ".env" -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\s*APP_PORT\s*=' } | Select-Object -First 1
  if ($line) { return ($line -split "=", 2)[1].Trim() } else { return "3000" }
}
function OpenBrowser {
  $url = "http://localhost:$(AppPort)"
  Say "주소: $url" Green
  if (-not $NoBrowser) { Start-Sleep -Seconds 5; Start-Process $url }
}

try {
  & docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    Say "[!] Docker Desktop이 켜져 있지 않습니다." Yellow
    Say "    시작 메뉴에서 Docker Desktop을 켜고, 고래 아이콘이 멈출 때까지 기다린 뒤 다시 실행하세요."
    Done 1
  }

  switch ($Action) {
    "install" {
      Say "============================================" Cyan
      Say "  위원트(WeWant) 설치 - 처음 한 번만 실행" Cyan
      Say "============================================" Cyan
      if (Test-Path ".installed") {
        Say "`n[!] 이미 설치되어 있습니다." Yellow
        Say "    다시 설치하면 지금 데이터가 꾸러미에 들어 있던 데이터로 덮어써집니다. 되돌릴 수 없습니다."
        Say "    평소에는 '시작.bat'을 쓰세요."
        $answer = Read-Host "    그래도 다시 설치하려면 Y를 입력하고 Enter"
        if ($answer -ne "Y" -and $answer -ne "y") { Done 0 }
      }
      $dump = Get-ChildItem "backups\wewant_*.dump" -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
      if (-not $dump) { throw "backups 폴더에 데이터 파일(wewant_*.dump)이 없습니다." }

      Say "`n[1/5] 프로그램을 불러오는 중입니다 (몇 분 걸립니다)..."
      Run @("load", "-i", "wewant-images.tar")
      Say "[2/5] DB를 켜는 중입니다..."
      Run @("compose", "up", "-d", "--wait", "db", "backup")
      Say "[3/5] 데이터를 되살리는 중입니다 ($($dump.Name))..."
      Run @("compose", "exec", "-T", "backup", "sh", "/scripts/restore.sh", "/backups/$($dump.Name)")
      Say "[4/5] 화면을 켜는 중입니다..."
      Run @("compose", "up", "-d")
      Set-Content ".installed" "$(Get-Date -Format s) $($dump.Name)"
      Say "[5/5] 설치가 끝났습니다." Green
      OpenBrowser
      Say "다음부터는 '시작.bat'으로 켜고 '종료.bat'으로 끕니다."
    }
    "start" {
      if (-not (Test-Path ".installed")) { throw "아직 설치하지 않았습니다. 먼저 '설치.bat'을 실행하세요." }
      Say "위원트를 켜는 중입니다..."
      Run @("compose", "up", "-d")
      OpenBrowser
    }
    "stop" {
      Say "위원트를 끄는 중입니다 (데이터는 그대로 남습니다)..."
      Run @("compose", "stop")
      Say "꺼졌습니다." Green
    }
    "backup" {
      Say "지금 바로 백업합니다..."
      Run @("compose", "exec", "-T", "backup", "sh", "/scripts/backup.sh")
      Say "backups 폴더에 저장되었습니다." Green
    }
  }
  Done 0
} catch {
  Say "`n[!] 문제가 생겼습니다: $($_.Exception.Message)" Red
  Say "    읽어주세요.txt의 '문제가 생기면'을 참고하세요."
  Done 1
}
