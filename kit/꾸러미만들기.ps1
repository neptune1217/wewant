<#
  위원트 설치 꾸러미 만들기 — 이 PC에서 돌아가는 시스템(프로그램·설정·지금 데이터)을 폴더 하나로 묶는다.
  받는 PC는 Docker Desktop만 있으면 "설치.bat" 한 번으로 똑같이 설치된다.

  실행 (프로젝트 폴더에서, PowerShell):
    powershell -ExecutionPolicy Bypass -File .\kit\꾸러미만들기.ps1
    powershell -ExecutionPolicy Bypass -File .\kit\꾸러미만들기.ps1 -OutDir D:\wewant-kit

  주의: .env(비밀번호 등)와 지금 DB 데이터가 그대로 들어간다. 꾸러미를 전달할 때 관리에 주의한다.
#>
param(
  [string]$OutDir = "C:\wewant-kit"
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Step($msg) { Write-Host "`n== $msg" -ForegroundColor Cyan }
function Run($exe, [string[]]$argv) {
  & $exe @argv
  if ($LASTEXITCODE -ne 0) { throw "$exe $($argv -join ' ') 실패 (코드 $LASTEXITCODE)" }
}

if (-not (Test-Path ".env")) { throw ".env가 없습니다. 운영 서버를 설치한 폴더에서 실행하세요." }
if ((Test-Path $OutDir) -and (Get-ChildItem $OutDir -Force | Select-Object -First 1)) {
  throw "$OutDir 폴더가 비어 있지 않습니다. 다른 폴더를 -OutDir로 지정하거나 비운 뒤 다시 실행하세요."
}
# 소스코드.zip은 커밋된 내용만 담는다 — 고친 채 커밋하지 않은 파일이 있으면 알려 준다
if (git status --porcelain) {
  Write-Host "주의: 커밋하지 않은 변경이 있습니다. 소스코드.zip에는 마지막 커밋까지만 들어갑니다." -ForegroundColor Yellow
}

Step "1/5 프로그램 이미지 만들기 (지금 코드 기준)"
Run docker @("compose", "build")
Run docker @("pull", "postgres:17-alpine")

Step "2/5 지금 데이터 백업"
Run docker @("compose", "up", "-d", "--wait", "db", "backup")
Run docker @("compose", "exec", "-T", "backup", "sh", "/scripts/backup.sh")
# 자동·수동 백업 이름(wewant_YYYYMMDD_HHMM.dump)만 — 다른 이름의 백업은 고르지 않는다
$dump = Get-ChildItem "backups\wewant_*.dump" | Where-Object { $_.Name -match '^wewant_\d{8}_\d{4}\.dump$' } |
  Sort-Object Name | Select-Object -Last 1
if (-not $dump) { throw "백업 파일을 찾지 못했습니다." }
Write-Host "   데이터: $($dump.Name)"

Step "3/5 파일 모으기 → $OutDir"
New-Item -ItemType Directory -Force -Path $OutDir, "$OutDir\backups", "$OutDir\scripts" | Out-Null
Copy-Item "docker-compose.yml", ".env" -Destination $OutDir
Copy-Item "scripts\*.sh" -Destination "$OutDir\scripts"
Copy-Item $dump.FullName -Destination "$OutDir\backups"
Copy-Item "kit\*.bat", "kit\wewant.ps1", "kit\읽어주세요.txt" -Destination $OutDir
# 이어서 개발할 사람을 위한 소스코드 (마지막 커밋 기준, .env·빌드 결과·node_modules는 빠짐)
Run git @("archive", "--format=zip", "-o", "$OutDir\소스코드.zip", "HEAD")
Write-Host "   소스코드: $(git log -1 --format='%h %s')"

Step "4/5 프로그램 이미지를 파일로 저장 (몇 분 걸립니다)"
Run docker @("save", "-o", "$OutDir\wewant-images.tar", "wewant-app", "wewant-tools", "postgres:17-alpine")

Step "5/5 완료"
$size = (Get-ChildItem $OutDir -Recurse -File | Measure-Object Length -Sum).Sum / 1GB
Write-Host ("   {0}  (약 {1:N1}GB)" -f $OutDir, $size) -ForegroundColor Green
Write-Host "   이 폴더를 통째로 USB·공유폴더로 전달하세요. 받는 쪽은 읽어주세요.txt → 설치.bat"
