#!/bin/sh
# backup 컨테이너의 시작 스크립트 — 매일 BACKUP_AT(기본 02:00, 한국 시간)에 backup.sh를 한 번 실행한다.
set -u
AT="${BACKUP_AT:-02:00}"
echo "[backup] 시작: 매일 ${AT}에 백업, ${BACKUP_KEEP_DAYS:-14}일 보관 (/backups)"
LAST=""
while true; do
  NOW="$(date +%H:%M)"
  TODAY="$(date +%F)"
  if [ "$NOW" = "$AT" ] && [ "$LAST" != "$TODAY" ]; then
    sh /scripts/backup.sh || echo "[backup] $(date '+%F %T') 실패 — 로그를 확인하세요"
    LAST="$TODAY"
  fi
  sleep 30
done
