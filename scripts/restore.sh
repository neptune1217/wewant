#!/bin/sh
# 백업 파일로 DB 되돌리기 — 지금 DB 내용을 백업 시점으로 덮어쓴다. 되돌릴 수 없으니 신중히.
#   1) docker compose stop app
#   2) docker compose exec backup sh /scripts/restore.sh /backups/wewant_YYYYMMDD_HHMM.dump
#   3) docker compose start app
set -eu
FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "사용법: sh /scripts/restore.sh /backups/wewant_YYYYMMDD_HHMM.dump"
  echo "있는 백업:"; ls -1 /backups/wewant_*.dump 2>/dev/null || echo "  (없음)"
  exit 1
fi
echo "[restore] $(basename "$FILE") → DB ${PGDATABASE} 복원 시작"
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$PGDATABASE" "$FILE"
echo "[restore] 완료. app을 다시 시작하세요: docker compose start app"
