#!/usr/bin/env bash
# =====================================================================
# Cài đặt VPS Ubuntu (22.04 / 24.04) mới tinh để chạy Night Food.
# Chạy MỘT LẦN với quyền root:
#     sudo bash server-setup.sh            (tạo user "deploy")
#     sudo bash server-setup.sh tenkhac    (tạo user tên khác)
# Dùng được cho VPS thường (đăng nhập root) và Oracle Cloud (đăng nhập ubuntu, rồi sudo).
# Chạy lại nhiều lần cũng không sao (bước nào xong rồi sẽ bỏ qua).
#
# Script làm:
#   1. Cập nhật hệ thống, đặt múi giờ Việt Nam
#   2. Tạo user riêng để deploy (không dùng root hằng ngày)
#   3. Cài Docker + Docker Compose
#   4. Tạo 2GB swap (để build Next.js không bị hết RAM)
#   5. Tường lửa: chỉ mở SSH, 80, 443
#   6. Tự cài bản vá bảo mật, chặn dò mật khẩu SSH (fail2ban)
#   7. Tắt đăng nhập root và đăng nhập bằng mật khẩu, CHỈ KHI user deploy đã có SSH key
# =====================================================================
set -euo pipefail

DEPLOY_USER="${1:-deploy}"
SWAP_SIZE_GB=2

# Oracle Cloud có tường lửa iptables riêng trong máy, xử lý khác VPS thường
IS_ORACLE=false
if grep -qi 'OracleCloud' /sys/class/dmi/id/chassis_asset_tag 2>/dev/null; then
  IS_ORACLE=true
fi

say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
ok() { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;31m! %s\033[0m\n' "$*"; }

if [[ $EUID -ne 0 ]]; then
  warn "Hãy chạy với quyền root: sudo bash $0"
  exit 1
fi
if ! grep -qiE 'ubuntu' /etc/os-release; then
  warn "Script viết cho Ubuntu; hệ điều hành khác có thể không chạy đúng."
fi

export DEBIAN_FRONTEND=noninteractive

say "1/7 Cập nhật hệ thống"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl git gnupg fail2ban unattended-upgrades
# Trên Oracle KHÔNG cài ufw: ufw sẽ gỡ bộ luật iptables mặc định của Oracle
$IS_ORACLE || apt-get install -yq ufw
timedatectl set-timezone Asia/Ho_Chi_Minh
ok "Đã cập nhật, múi giờ: $(timedatectl show -p Timezone --value)"
$IS_ORACLE && ok "Phát hiện máy Oracle Cloud"

say "2/7 Tạo user ${DEPLOY_USER}"
if id "$DEPLOY_USER" &>/dev/null; then
  ok "User ${DEPLOY_USER} đã có"
else
  adduser --disabled-password --gecos "" "$DEPLOY_USER"
  ok "Đã tạo user ${DEPLOY_USER}"
fi
usermod -aG sudo "$DEPLOY_USER"
# Cho phép deploy chạy sudo không cần mật khẩu (user này không có mật khẩu, chỉ đăng nhập bằng key)
echo "${DEPLOY_USER} ALL=(ALL) NOPASSWD:ALL" >"/etc/sudoers.d/90-${DEPLOY_USER}"
chmod 440 "/etc/sudoers.d/90-${DEPLOY_USER}"

# Chép SSH key (gắn lúc tạo VPS) sang deploy: của root, và của user đang dùng sudo (Oracle: ubuntu)
DEPLOY_HOME=$(getent passwd "$DEPLOY_USER" | cut -d: -f6)
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$DEPLOY_HOME/.ssh"
touch "$DEPLOY_HOME/.ssh/authorized_keys"
KEY_SOURCES=(/root/.ssh/authorized_keys)
if [[ -n "${SUDO_USER:-}" && "$SUDO_USER" != "root" ]]; then
  KEY_SOURCES+=("$(getent passwd "$SUDO_USER" | cut -d: -f6)/.ssh/authorized_keys")
fi
for src in "${KEY_SOURCES[@]}"; do
  if [[ -s "$src" ]]; then
    # Gộp và bỏ dòng trùng
    sort -u "$src" "$DEPLOY_HOME/.ssh/authorized_keys" -o "$DEPLOY_HOME/.ssh/authorized_keys"
    ok "Đã chép SSH key từ $src sang ${DEPLOY_USER}"
  fi
done
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/.ssh/authorized_keys"
chmod 600 "$DEPLOY_HOME/.ssh/authorized_keys"

say "3/7 Cài Docker"
if command -v docker &>/dev/null; then
  ok "Docker đã có: $(docker --version)"
else
  # Theo hướng dẫn chính thức: https://docs.docker.com/engine/install/ubuntu/
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  # shellcheck disable=SC1091
  CODENAME=$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${CODENAME} stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  ok "Đã cài $(docker --version)"
fi
usermod -aG docker "$DEPLOY_USER"
# Giới hạn log của Docker để không đầy ổ cứng
if [[ ! -f /etc/docker/daemon.json ]]; then
  echo '{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }' >/etc/docker/daemon.json
  systemctl restart docker
fi
systemctl enable --now docker >/dev/null

say "4/7 Swap ${SWAP_SIZE_GB}GB"
if [[ -n "$(swapon --show --noheadings)" ]]; then
  ok "Đã có swap: $(swapon --show --noheadings | awk '{print $1, $3}')"
else
  fallocate -l "${SWAP_SIZE_GB}G" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
  sysctl -q vm.swappiness=10
  echo 'vm.swappiness=10' >/etc/sysctl.d/99-swappiness.conf
  ok "Đã tạo swap ${SWAP_SIZE_GB}GB"
fi

if $IS_ORACLE; then
  say "5/7 Tường lửa (iptables của Oracle)"
  # Ảnh Ubuntu của Oracle chặn mọi cổng trừ 22 bằng một dòng REJECT trong /etc/iptables/rules.v4.
  # Thêm luật mở 80, 443 NGAY TRƯỚC dòng REJECT, ở cả file (giữ sau khi khởi động lại) và bộ luật đang chạy.
  RULES=/etc/iptables/rules.v4
  if [[ -f "$RULES" ]] && ! grep -q 'night-food' "$RULES"; then
    cp "$RULES" "$RULES.bak-night-food"
    sed -i '0,/^-A INPUT -j REJECT/s//-A INPUT -p tcp -m state --state NEW -m tcp --dport 80 -m comment --comment night-food -j ACCEPT\n-A INPUT -p tcp -m state --state NEW -m tcp --dport 443 -m comment --comment night-food -j ACCEPT\n-A INPUT -p udp -m udp --dport 443 -m comment --comment night-food -j ACCEPT\n&/' "$RULES"
  fi
  # Áp dụng ngay cho bộ luật đang chạy: chèn vào trước dòng REJECT đầu tiên của INPUT
  for rule in "-p tcp -m state --state NEW -m tcp --dport 80" "-p tcp -m state --state NEW -m tcp --dport 443" "-p udp -m udp --dport 443"; do
    # shellcheck disable=SC2086
    if ! iptables -C INPUT $rule -m comment --comment night-food -j ACCEPT 2>/dev/null; then
      pos=$(iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" {print $1; exit}')
      # shellcheck disable=SC2086
      iptables -I INPUT "${pos:-1}" $rule -m comment --comment night-food -j ACCEPT
    fi
  done
  ok "Đã mở 80, 443 trong máy"
  warn "Còn 1 việc trên trang Oracle: mở cổng 80, 443 ở Security List (DEPLOY.md, phần Oracle bước O3)."
else
  say "5/7 Tường lửa (UFW)"
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  ufw allow OpenSSH >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw allow 443/udp >/dev/null # HTTP/3
  ufw --force enable >/dev/null
  ok "Chỉ mở: SSH, 80, 443"
  warn "Lưu ý: Docker tự mở cổng mà nó publish, không qua UFW. docker-compose.prod.yml chỉ publish 80/443."
fi

say "6/7 Tự vá bảo mật + chặn dò mật khẩu"
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null
systemctl enable --now fail2ban >/dev/null
ok "Đã bật unattended-upgrades và fail2ban"

say "7/7 Khoá SSH"
if [[ -s "$DEPLOY_HOME/.ssh/authorized_keys" ]]; then
  cat >/etc/ssh/sshd_config.d/90-night-food.conf <<EOF
# Tạo bởi server-setup.sh
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
EOF
  sshd -t
  systemctl reload ssh 2>/dev/null || systemctl reload sshd
  ok "Đã tắt đăng nhập root và đăng nhập bằng mật khẩu"
  warn "TRƯỚC KHI ĐÓNG cửa sổ này: mở cửa sổ mới và thử  ssh ${DEPLOY_USER}@<IP-VPS>  xem vào được chưa."
else
  warn "User ${DEPLOY_USER} CHƯA có SSH key nên mình KHÔNG khoá SSH (tránh bạn bị khoá ngoài)."
  warn "Thêm key vào ${DEPLOY_HOME}/.ssh/authorized_keys rồi chạy lại script này."
fi

printf '\n\033[1;32m🎉 Xong! Bước tiếp theo: đăng nhập bằng user %s và làm tiếp theo DEPLOY.md (bước 4).\033[0m\n' "$DEPLOY_USER"
