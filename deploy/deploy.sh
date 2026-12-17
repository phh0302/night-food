#!/usr/bin/env bash
# =====================================================================
# Cập nhật Night Food trên VPS lên bản mới nhất của nhánh main.
# Chạy trên VPS, trong thư mục project:   bash deploy/deploy.sh
# GitHub Actions cũng gọi script này mỗi khi CI trên main chạy xanh.
#
# Các bước: lấy code mới → sao lưu DB → build image → khởi động lại
#           → chờ API & web khoẻ → dọn image cũ.
#
# Lưu ý kỹ thuật: bước "lấy code mới" có thể ghi đè chính file này. Vì vậy
# toàn bộ script nằm trong hàm main (bash đọc hết rồi mới chạy), và sau khi
# lấy code xong, script tự chạy lại bằng bản mới vừa tải về.
# =====================================================================
set -euo pipefail

say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
fail() {
  printf '\033[1;31m✘ %s\033[0m\n' "$*" >&2
  exit 1
}

main() {
  cd "$(dirname "$0")/.."
  local COMPOSE=(docker compose -f docker-compose.prod.yml --env-file .env.production)
  local BRANCH="${DEPLOY_BRANCH:-main}"
  # Chờ tối đa HEALTH_ATTEMPTS × HEALTH_INTERVAL giây cho mỗi dịch vụ (mặc định 2 phút)
  local ATTEMPTS="${HEALTH_ATTEMPTS:-40}" INTERVAL="${HEALTH_INTERVAL:-3}"

  [[ -f .env.production ]] || fail "Chưa có .env.production (cp .env.production.example .env.production rồi điền)"
  if grep -qE 'doi_thanh_|ten-mien-cua-ban' .env.production; then
    fail ".env.production còn giá trị mẫu (doi_thanh_..., ten-mien-cua-ban). Hãy điền giá trị thật."
  fi

  if [[ -z "${DEPLOY_REEXEC:-}" ]]; then
    say "Lấy code mới nhất (${BRANCH})"
    git fetch --quiet origin "$BRANCH"
    local old
    old=$(git rev-parse --short HEAD)
    # Máy chủ không sửa code trực tiếp nên đưa về đúng bản trên GitHub
    git reset --quiet --hard "origin/${BRANCH}"
    # Chạy lại bằng phiên bản script vừa tải về
    DEPLOY_REEXEC=1 DEPLOY_OLD_REV="$old" exec bash "./deploy/deploy.sh" "$@"
  fi
  echo "Phiên bản: ${DEPLOY_OLD_REV:-?} → $(git rev-parse --short HEAD)"

  local running
  running=$("${COMPOSE[@]}" ps --status running --services 2>/dev/null || true)
  if grep -qx postgres <<<"$running"; then
    say "Sao lưu database trước khi cập nhật (phòng migration lỗi)"
    "${COMPOSE[@]}" exec -T backup sh /usr/local/bin/backup.sh || fail "Sao lưu thất bại, dừng deploy"
  fi

  say "Build image"
  "${COMPOSE[@]}" build --pull

  say "Khởi động lại dịch vụ"
  "${COMPOSE[@]}" up -d --remove-orphans

  say "Chờ API và web sẵn sàng"
  local service status i
  for service in api web; do
    for ((i = 1; i <= ATTEMPTS; i++)); do
      status=$("${COMPOSE[@]}" ps --format '{{.Health}}' "$service" 2>/dev/null || true)
      [[ "$status" == "healthy" ]] && break
      if ((i == ATTEMPTS)); then
        "${COMPOSE[@]}" logs --tail 60 "$service" || true
        fail "${service} không khoẻ sau $((ATTEMPTS * INTERVAL)) giây (xem log ở trên)"
      fi
      sleep "$INTERVAL"
    done
    echo "✔ ${service}: healthy"
  done

  say "Dọn image cũ"
  docker image prune -f >/dev/null

  printf '\n\033[1;32m🎉 Đã deploy %s thành công lúc %s\033[0m\n' "$(git rev-parse --short HEAD)" "$(date '+%H:%M %d/%m/%Y')"
}

main "$@"
exit
