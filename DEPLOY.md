# Đưa Night Food lên Internet (domain + HTTPS)

Hướng dẫn từng bước cho người làm lần đầu. Làm lần lượt từ trên xuống, mỗi bước có phần **"Kiểm tra"** để biết đã đúng chưa.

Kết quả cuối cùng:

- `https://ten-mien.com` → trang web (khách, chủ quán, admin)
- `https://api.ten-mien.com` → API + realtime
- Tự có HTTPS, tự gia hạn chứng chỉ
- Sao lưu database mỗi ngày lúc 03:30
- Mỗi lần push lên `main` và CI xanh → máy chủ tự cập nhật

```
Điện thoại / máy tính
        │  HTTPS
        ▼
┌──────────────── VPS (Docker) ────────────────┐
│ Caddy :80 :443  ──►  web :3000  ──┐           │
│        │                          ▼           │
│        └──────────►  api :4000 ──► Postgres   │
│                           └──────► Redis      │
│ backup (pg_dump mỗi ngày → ./backups)         │
└───────────────────────────────────────────────┘
```

---

> **Muốn chạy miễn phí (0 đồng)?** Làm theo **[Phần A – Oracle Cloud + DuckDNS](#phần-a--miễn-phí-oracle-cloud--duckdns)** ở cuối file thay cho bước 0–2, rồi quay lại làm tiếp từ **bước 3**.

## Bước 0 – Chuẩn bị

| Cần có                       | Gợi ý                                                                                                                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tên miền**                 | `.com` hoặc `.vn`. Mua ở Cloudflare Registrar, Namecheap, hoặc nhà đăng ký trong nước (`.vn` bắt buộc mua ở nhà đăng ký VN)                                                                   |
| **VPS**                      | Ubuntu **24.04**, tối thiểu **2 GB RAM**, 1–2 vCPU, 40 GB SSD. Chọn máy chủ ở **Singapore** hoặc **Việt Nam** cho nhanh. Ví dụ: Vultr, DigitalOcean, Linode, hoặc nhà cung cấp VPS trong nước |
| **SSH key** trên máy Windows | Xem ngay bên dưới                                                                                                                                                                             |

**Tạo SSH key trên Windows** (PowerShell, làm một lần):

```powershell
ssh-keygen -t ed25519 -C "ha-pham-laptop"
# Nhấn Enter để lưu ở chỗ mặc định; nên đặt passphrase
Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub
```

Copy dòng bắt đầu bằng `ssh-ed25519 ...`. Khi tạo VPS, chọn **"Add SSH key"** và dán dòng này vào.

> Không gửi file `id_ed25519` (không có `.pub`) cho ai, kể cả mình. Đó là chìa khoá bí mật.

---

## Bước 1 – Trỏ tên miền về VPS

Lấy **IP** của VPS (trang quản lý VPS có ghi). Vào trang quản lý DNS của tên miền, tạo **3 bản ghi A**:

| Loại | Tên   | Giá trị    |
| ---- | ----- | ---------- |
| A    | `@`   | IP của VPS |
| A    | `www` | IP của VPS |
| A    | `api` | IP của VPS |

> Dùng Cloudflare: để **đám mây xám (DNS only)** cho cả 3 bản ghi lúc đầu. Khi HTTPS đã chạy ổn mới bật đám mây cam nếu muốn, và chọn chế độ SSL **Full (strict)**.

**Kiểm tra** (có thể mất 5–30 phút để DNS cập nhật):

```powershell
nslookup ten-mien.com
nslookup api.ten-mien.com
```

Cả hai phải ra đúng IP VPS.

---

## Bước 2 – Cài đặt VPS (chạy 1 lần)

Từ thư mục project trên máy Windows, gửi script lên VPS rồi chạy:

```powershell
scp deploy/server-setup.sh root@IP-VPS:/root/
ssh root@IP-VPS "bash /root/server-setup.sh"
```

Script sẽ: cập nhật hệ thống, đặt giờ Việt Nam, tạo user `deploy`, cài Docker, tạo 2GB swap, bật tường lửa (chỉ mở SSH, 80, 443), tự cài bản vá bảo mật, chặn dò mật khẩu, và **tắt đăng nhập root bằng mật khẩu**.

**Kiểm tra** – mở **cửa sổ PowerShell mới** (đừng đóng cửa sổ cũ):

```powershell
ssh deploy@IP-VPS
docker run --rm hello-world
```

Thấy `Hello from Docker!` là xong. Nếu không vào được bằng `deploy`, quay lại cửa sổ cũ để sửa.

---

## Bước 3 – Cho VPS tải code từ GitHub

Đăng nhập `ssh deploy@IP-VPS`, tạo khoá riêng để VPS đọc repo:

```bash
ssh-keygen -t ed25519 -C "vps-night-food" -f ~/.ssh/github -N ""
cat ~/.ssh/github.pub
```

Vào GitHub → repo `night-food` → **Settings → Deploy keys → Add deploy key**: dán dòng vừa in ra, **không** tick "Allow write access".

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/github
  IdentitiesOnly yes
EOF
git clone git@github.com:phh0302/night-food.git ~/night-food
cd ~/night-food
```

**Kiểm tra:** `ls` thấy `docker-compose.prod.yml`, `deploy/`, `apps/`.

---

## Bước 4 – Điền cấu hình

```bash
cd ~/night-food
cp .env.production.example .env.production
# Tạo sẵn 2 chuỗi bí mật, copy để dán vào file
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 32)"
nano .env.production
```

Sửa các dòng:

- `DOMAIN=` tên miền của bạn, **không** có `https://`, **không** có `www` (vd `nightfood.vn`)
- `ACME_EMAIL=` email của bạn
- `POSTGRES_PASSWORD=`, `JWT_ACCESS_SECRET=` dán 2 chuỗi vừa tạo
- Thông báo đẩy (không bắt buộc): trên **máy Windows** chạy `pnpm push:keys`, dán 2 dòng `VAPID_...` vào

Lưu: `Ctrl+O`, `Enter`, `Ctrl+X`.

```bash
chmod 600 .env.production   # chỉ user deploy đọc được
```

> **Giữ lại mật khẩu database ở chỗ an toàn** (trình quản lý mật khẩu). Mất file này thì không mở được bản sao lưu.

---

## Bước 5 – Chạy lần đầu

```bash
cd ~/night-food
bash deploy/deploy.sh
```

Lần đầu mất khoảng **5–10 phút** (tải image, build). Thấy dòng `🎉 Đã deploy ... thành công` là xong.

**Kiểm tra:**

- Mở `https://api.ten-mien.com/health` → thấy `"status":"ok","database":"ok"`
- Mở `https://ten-mien.com` → thấy trang chủ, có ổ khoá HTTPS
- Trang chủ ghi "0 quán đang mở" là đúng: database thật đang trống

---

## Bước 6 – Tạo tài khoản admin

```bash
cd ~/night-food
docker compose -f docker-compose.prod.yml --env-file .env.production \
  exec api node dist/db/create-admin.js 0901234567 "Tên của bạn"
```

Nhập mật khẩu (ít nhất 8 ký tự; gõ không hiện ra màn hình là bình thường). Sau đó đăng nhập trên web bằng số điện thoại này.

> Trên máy chủ thật **không chạy** `pnpm db:seed` (lệnh này xoá sạch dữ liệu, và đã bị chặn khi chạy production).

---

## Bước 7 – Thử trên 2 điện thoại thật

1. Điện thoại 1: đăng ký tài khoản **chủ quán**, tạo quán, thêm món, cài giờ mở cửa.
2. Máy tính: đăng nhập **admin**, duyệt quán.
3. Điện thoại 1: vào **Đơn hàng**, bấm **Bật chuông**, bấm **Thông báo khi tắt màn hình**.
4. Điện thoại 2: đăng ký **khách**, đặt món.
5. Điện thoại 1 kêu chuông / hiện thông báo → nhận đơn → điện thoại 2 thấy ngay.

Cài như app: mở web trên điện thoại → menu trình duyệt → **Thêm vào màn hình chính**. Trên iPhone phải mở từ icon ngoài màn hình chính thì mới bật được thông báo.

---

## Bước 8 – Tự deploy khi push code

**8.1.** Trên **VPS**, tạo khoá riêng cho GitHub Actions và cho phép nó đăng nhập:

```bash
ssh-keygen -t ed25519 -C "github-actions" -f ~/.ssh/actions -N ""
cat ~/.ssh/actions.pub >> ~/.ssh/authorized_keys
cat ~/.ssh/actions          # copy TOÀN BỘ, gồm cả dòng BEGIN và END
```

**8.2.** GitHub → repo → **Settings → Secrets and variables → Actions → New repository secret**, tạo 3 secret:

| Tên           | Giá trị                                 |
| ------------- | --------------------------------------- |
| `VPS_HOST`    | IP của VPS                              |
| `VPS_USER`    | `deploy`                                |
| `VPS_SSH_KEY` | nội dung file `~/.ssh/actions` vừa copy |

Xong thì xoá bản private key trên VPS cho an toàn: `rm ~/.ssh/actions` (giữ `actions.pub`).

**8.3.** Từ giờ: push lên `main` → CI chạy → CI xanh → **Deploy** tự chạy (xem tab **Actions**). Muốn deploy tay: tab Actions → **Deploy** → **Run workflow**.

**Kiểm tra:** sửa một chữ nhỏ, push, đợi tab Actions có 2 dấu xanh (CI, Deploy), tải lại web thấy thay đổi.

---

## Bước 9 – Theo dõi web có đang sống không

Tạo tài khoản miễn phí ở **UptimeRobot** (uptimerobot.com) → **Add New Monitor**:

- Loại: **Keyword**
- URL: `https://api.ten-mien.com/health`
- Keyword: `"database":"ok"` (báo động khi **không** thấy chữ này)
- Kiểm tra mỗi 5 phút, gửi cảnh báo về email / Telegram

Tạo thêm 1 monitor loại **HTTP(s)** cho `https://ten-mien.com`.

---

## Sao lưu và khôi phục database

Bản sao lưu nằm ở `~/night-food/backups/` trên VPS, mỗi ngày 1 file, giữ 7 ngày. Mỗi lần deploy cũng tự sao lưu trước.

**Sao lưu ngay:**

```bash
cd ~/night-food
docker compose -f docker-compose.prod.yml --env-file .env.production exec backup sh /usr/local/bin/backup.sh
```

**Tải bản sao lưu về máy Windows** (nên làm mỗi tuần, phòng VPS hỏng hẳn):

```powershell
scp "deploy@IP-VPS:night-food/backups/*.sql.gz" D:\night-food-backups\
```

**Khôi phục** (ghi đè toàn bộ dữ liệu hiện tại!):

```bash
cd ~/night-food
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
$C stop api web                                   # tạm dừng để không ai ghi dữ liệu
$C exec backup sh /usr/local/bin/backup.sh        # sao lưu bản hiện tại phòng nhầm
gunzip -c backups/nightfood-20261218-033000.sql.gz | $C exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
$C start api web
```

> Nên **thử khôi phục một lần** (vd trên máy dev) để chắc bản sao lưu dùng được. Bản sao lưu chưa từng thử khôi phục thì chưa chắc là bản sao lưu.

---

## Lệnh hay dùng trên VPS

```bash
cd ~/night-food
C="docker compose -f docker-compose.prod.yml --env-file .env.production"

$C ps                       # trạng thái các dịch vụ
$C logs -f --tail 100 api   # xem log API (Ctrl+C để thoát)
$C logs -f caddy            # log HTTPS / chứng chỉ
$C restart api              # khởi động lại API
bash deploy/deploy.sh          # cập nhật lên code mới nhất
df -h && free -h            # dung lượng ổ cứng, RAM
```

---

## Gặp lỗi

| Hiện tượng                                        | Nguyên nhân hay gặp                                                             | Cách xử lý                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Trình duyệt báo "không an toàn" / không có HTTPS  | DNS chưa trỏ đúng, hoặc cổng 80 bị chặn                                         | `nslookup` lại (bước 1); xem `$C logs caddy`; kiểm tra tường lửa của nhà cung cấp VPS có mở 80, 443 không |
| `502 Bad Gateway`                                 | API hoặc web chưa chạy xong / bị lỗi                                            | `$C ps` xem dịch vụ nào không `healthy`, rồi `$C logs <tên>`                                              |
| Build bị dừng, log có `Killed`                    | Hết RAM khi build                                                               | Kiểm tra swap: `free -h` (phải có Swap 2G). Chạy lại `server-setup.sh` nếu chưa có                        |
| Đăng nhập xong bị văng ra ngay                    | `DOMAIN` sai (có `https://` hoặc `www`)                                         | Sửa `.env.production`, chạy lại `bash deploy/deploy.sh`                                                   |
| Chủ quán không nhận đơn realtime                  | Bật đám mây cam Cloudflare nhưng tắt WebSocket                                  | Cloudflare → Network → bật **WebSockets**                                                                 |
| Không bật được thông báo đẩy                      | Thiếu `VAPID_...` trong `.env.production`, hoặc iPhone chưa "Thêm vào MH chính" | Điền key, deploy lại; trên iPhone mở từ màn hình chính                                                    |
| Deploy GitHub Actions lỗi `ssh: handshake failed` | Sai `VPS_SSH_KEY`                                                               | Dán lại toàn bộ private key, gồm dòng `-----BEGIN` và `-----END`                                          |

---

## Phần A – Miễn phí: Oracle Cloud + DuckDNS

Thay cho **bước 0, 1, 2** ở trên. Làm xong phần này thì quay lại làm tiếp từ **bước 3**.

|          | Dùng                                                  | Chi phí |
| -------- | ----------------------------------------------------- | ------- |
| Máy chủ  | Oracle Cloud "Always Free": máy ARM 2 nhân, 12 GB RAM | 0đ      |
| Tên miền | DuckDNS: `ten-ban-chon.duckdns.org`                   | 0đ      |
| HTTPS    | Let's Encrypt (Caddy tự lo)                           | 0đ      |

> ⚠️ **Cần biết trước:**
>
> - Khu vực đông người dùng hay **hết máy miễn phí**, có khi phải thử lại nhiều ngày.
> - Oracle **có thể thu hồi máy** nếu trong 7 ngày CPU, mạng và RAM đều rất thấp (web ít người dùng dễ rơi vào). Vì vậy **phải tải bản sao lưu về máy mình mỗi tuần** (bước A7).
> - Khi có quán thật dùng, nên chuyển sang VPS trả phí; dữ liệu chuyển được nguyên vẹn bằng sao lưu và khôi phục.

### A1. Tạo SSH key trên Windows

Giống bước 0: `ssh-keygen -t ed25519`, rồi lấy nội dung `id_ed25519.pub`.

### A2. Đăng ký Oracle Cloud

1. Vào trang Oracle Cloud Free Tier, bấm **Start for free**.
2. **Home Region:** chọn **Singapore** (hoặc **Japan East – Tokyo** nếu Singapore hay hết máy).
   **Không đổi được về sau**, và máy miễn phí chỉ tạo được ở Home Region.
3. Xác minh bằng thẻ thanh toán (Oracle có thể tạm giữ một khoản nhỏ rồi hoàn lại).
4. **Không** bấm nâng cấp lên tài khoản trả phí.

### A3. Tạo máy

**Menu ☰ → Compute → Instances → Create instance**:

| Mục          | Chọn                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Name         | `night-food`                                                                                                         |
| Image        | **Canonical Ubuntu 24.04** (bản thường, không chọn Minimal)                                                          |
| Shape        | **Ampere → VM.Standard.A1.Flex**, **2 OCPU, 12 GB RAM**. Không chọn nhiều hơn: vượt hạn mức miễn phí thì máy bị khoá |
| Networking   | Create new virtual cloud network + public subnet, bật **Assign a public IPv4 address**                               |
| Add SSH keys | **Paste public keys**: dán dòng `ssh-ed25519 ...`                                                                    |
| Boot volume  | Để mặc định (~50 GB, trong hạn mức 200 GB miễn phí)                                                                  |

Bấm **Create**. Nếu báo **"Out of capacity"**: đổi **Availability Domain** khác (nếu có) hoặc thử lại sau vài giờ; sáng sớm thường dễ hơn.

Máy chạy xong (chấm xanh **Running**) → ghi lại **Public IP address**.

### A4. Mở cổng 80 và 443 trên Oracle

Oracle chặn cổng ở 2 chỗ. Chỗ thứ nhất (trong máy) `server-setup.sh` tự mở; chỗ thứ hai bạn mở trên web:

Trang máy vừa tạo → mục **Primary VNIC** → bấm tên **Subnet** → **Security Lists** → **Default Security List** → **Add Ingress Rules**, thêm 3 dòng:

| Source CIDR | IP Protocol | Destination Port |
| ----------- | ----------- | ---------------- |
| `0.0.0.0/0` | TCP         | `80`             |
| `0.0.0.0/0` | TCP         | `443`            |
| `0.0.0.0/0` | UDP         | `443`            |

> Giao diện Oracle có thể đổi tên một số mục; tìm **Security List** hoặc **Ingress Rules** của subnet là đúng.

### A5. Tên miền miễn phí DuckDNS

1. Vào **duckdns.org**, đăng nhập bằng GitHub hoặc Google.
2. Ô **sub domain**: gõ tên muốn dùng (vd `nightfood-ha`) → **add domain**.
3. Ô **current ip** của tên đó: điền **Public IP** của máy Oracle → **update ip**.

Tên miền của bạn là `nightfood-ha.duckdns.org`. DuckDNS tự trỏ luôn mọi tên con (`api.nightfood-ha.duckdns.org`, `www...`) về cùng IP.

**Kiểm tra** (đợi 1–2 phút):

```powershell
nslookup nightfood-ha.duckdns.org
nslookup api.nightfood-ha.duckdns.org
```

Cả hai ra đúng IP Oracle là được.

### A6. Cài đặt máy

Máy Oracle đăng nhập bằng user **`ubuntu`** (không phải `root`):

```powershell
scp deploy/server-setup.sh ubuntu@IP-ORACLE:~/
ssh ubuntu@IP-ORACLE "sudo bash ~/server-setup.sh"
```

Script tự nhận ra máy Oracle: mở cổng 80, 443 trong máy, tạo user `deploy`, cài Docker, bật tự vá bảo mật…

**Kiểm tra:** mở cửa sổ PowerShell mới, chạy `ssh deploy@IP-ORACLE`, rồi `docker run --rm hello-world`.

→ Giờ quay lại làm tiếp từ **bước 3**. Ở **bước 4**, điền:

```
DOMAIN=nightfood-ha.duckdns.org
```

Web sẽ ở `https://nightfood-ha.duckdns.org`, API ở `https://api.nightfood-ha.duckdns.org`.

### A7. Tải bản sao lưu về máy mỗi tuần (bắt buộc với máy miễn phí)

Trên máy Windows:

````powershell
New-Item -ItemType Directory -Force D:
ight-food-backups | Out-Null
scp "deploy@IP-ORACLE:night-food/backups/*.sql.gz" D:
ight-food-backups```

Máy Oracle bị thu hồi thì tạo máy mới (A3–A6), deploy lại, rồi khôi phục từ bản sao lưu (mục "Sao lưu và khôi phục database").

### Lỗi hay gặp với Oracle + DuckDNS

| Hiện tượng | Cách xử lý |
|---|---|
| Không vào được web, `curl http://IP` treo | Chưa mở cổng ở Security List (A4) |
| Caddy báo lỗi xin chứng chỉ cho `api.` hoặc `www.` | `nslookup` 2 tên đó; nếu không ra IP thì báo mình để đổi cấu hình |
| Tạo máy báo "Out of capacity" nhiều ngày | Chuyển sang VPS trả phí rẻ, làm theo bước 0–2 ở đầu file |
| Máy bị "Stopped" / "disabled" | Kiểm tra lại máy có đúng 2 OCPU / 12 GB không; tải ngay bản sao lưu nếu còn đăng nhập được |

````
