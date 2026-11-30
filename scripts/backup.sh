#!/bin/sh
# DB 백업 한 번 실행 — backup 컨테이너 안에서 돈다 (PGHOST 등은 docker-compose.yml에서 받음)
#   수동 실행: docker compose exec backup sh /scripts/backup.sh
# 결과: ./backups/wewant_YYYYMMDD_HHMM.dump  (pg_dump 사용자 지정 형식, 복원은 restore.sh)
# 보관 기간(BACKUP_KEEP_DAYS, 기본 14일)보다 오래된 백업은 지운다.
set -eu
KEEP="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d_%H%M)"
FILE="/backups/wewant_${STAMP}.dump"
TMP="${FILE}.part"

pg_dump --format=custom --no-owner --file="$TMP"
mv "$TMP" "$FILE"
echo "[backup] $(date '+%F %T') 완료: $(basename "$FILE") ($(du -h "$FILE" | cut -f1))"

# 보관 기간이 지난 백업 지우기 (KEEP일보다 오래된 파일)
find /backups -name 'wewant_*.dump' -type f -mtime +"$((KEEP - 1))" -print -delete | sed 's/^/[backup] 오래된 백업 삭제: /'
