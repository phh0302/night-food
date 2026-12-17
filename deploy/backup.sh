#!/bin/sh
# Sao lưu database Postgres ra file .sql.gz
#   backup.sh         → sao lưu 1 lần ngay
#   backup.sh loop    → chạy mãi, sao lưu mỗi ngày lúc 03:30 (dùng trong docker-compose.prod.yml)
# Khôi phục: xem mục "Khôi phục database" trong DEPLOY.md
set -eu

BACKUP_DIR=/backups
KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
RUN_AT="${BACKUP_TIME:-03:30}"

backup_once() {
  mkdir -p "$BACKUP_DIR"
  file="$BACKUP_DIR/nightfood-$(date +%Y%m%d-%H%M%S).sql.gz"
  # Ghi ra file tạm, xong mới đổi tên: không bao giờ để lại file sao lưu dở dang
  if pg_dump --no-owner --clean --if-exists | gzip > "$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "[backup] $(date '+%F %T') xong: $file ($(du -h "$file" | cut -f1))"
  else
    rm -f "$file.tmp"
    echo "[backup] $(date '+%F %T') LỖI: sao lưu thất bại" >&2
    return 1
  fi
  # Xoá bản cũ hơn KEEP_DAYS ngày
  find "$BACKUP_DIR" -name 'nightfood-*.sql.gz' -mtime +"$KEEP_DAYS" -print -delete
}

# Số giây tới lần chạy kế tiếp. Chỉ dùng phép tính số học của shell,
# chạy được cả trên BusyBox (Alpine) lẫn Linux thường.
seconds_until_next_run() {
  # shellcheck disable=SC2046
  set -- $(date '+%H %M %S')
  h=${1#0}; m=${2#0}; s=${3#0}
  now=$(( ${h:-0} * 3600 + ${m:-0} * 60 + ${s:-0} ))
  run_h=${RUN_AT%%:*}; run_m=${RUN_AT##*:}
  run_h=${run_h#0}; run_m=${run_m#0}
  wait_s=$(( ${run_h:-0} * 3600 + ${run_m:-0} * 60 - now ))
  if [ "$wait_s" -le 0 ]; then wait_s=$((wait_s + 86400)); fi
  echo "$wait_s"
}

if [ "${1:-}" = "loop" ]; then
  echo "[backup] Sao lưu mỗi ngày lúc $RUN_AT, giữ $KEEP_DAYS ngày"
  while true; do
    wait_s=$(seconds_until_next_run)
    echo "[backup] Lần tới sau $((wait_s / 3600)) giờ $((wait_s % 3600 / 60)) phút"
    sleep "$wait_s"
    backup_once || true
  done
else
  backup_once
fi
