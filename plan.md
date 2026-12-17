# Night Food – Kế hoạch dự án

Web đặt đồ ăn đêm theo **mô hình A (sàn đơn giản)**: quán tự đăng menu, khách đặt đơn, quán tự giao hoặc khách đến lấy. Nền tảng không quản lý shipper.

---

## 1. Mục tiêu

- Có một sản phẩm **chạy thật trên domain riêng**, có HTTPS, dùng được trên điện thoại (PWA).
- 2–3 quán quen dùng thử thật sau khoảng 5 tuần.
- Dùng làm dự án chủ lực trong portfolio Fiverr: realtime, phân quyền 3 vai trò, tác vụ nền, deploy.

### Ngoài phạm vi bản MVP

- Shipper, điều phối giao hàng
- Thanh toán online qua cổng (chỉ COD trước, VietQR làm sau)
- App native (dùng PWA thay thế)
- Mã giảm giá, chương trình khuyến mãi

---

## 2. Vai trò người dùng

| Vai trò                 | Làm được gì                                                            |
| ----------------------- | ---------------------------------------------------------------------- |
| **Khách** (customer)    | Xem quán đang mở, xem menu, đặt đơn, theo dõi đơn, xem lịch sử đơn     |
| **Chủ quán** (merchant) | Tạo quán, cài giờ mở cửa, quản lý menu, bật/tắt món, nhận và xử lý đơn |
| **Admin**               | Duyệt hoặc khoá quán, xem thống kê, xử lý khiếu nại                    |

---

## 3. Tech stack

| Phần             | Công nghệ                                                        |
| ---------------- | ---------------------------------------------------------------- |
| Backend          | NestJS (TypeScript), Drizzle ORM                                 |
| Database         | PostgreSQL 16                                                    |
| Cache / hàng đợi | Redis + BullMQ                                                   |
| Realtime         | Socket.IO                                                        |
| Frontend         | Next.js (App Router), Tailwind CSS, PWA                          |
| Bản đồ           | Leaflet + OpenStreetMap                                          |
| Hạ tầng          | VPS Ubuntu, Docker Compose, Nginx, Let's Encrypt, Cloudflare DNS |
| CI/CD            | GitHub Actions                                                   |

### Cấu trúc thư mục (monorepo)

```
night-food/
├── apps/
│   ├── api/          # NestJS
│   └── web/          # Next.js (khách + quán + admin, chia theo route)
├── packages/
│   └── shared/       # type, enum, hằng số dùng chung (OrderStatus, ...)
├── docker/
│   ├── nginx/
│   └── postgres/
├── docker-compose.yml
├── docker-compose.prod.yml
├── .env.example
└── plan.md
```

---

## 4. Luồng đặt đơn

```
Khách chọn quán đang mở → thêm món vào giỏ → chọn Giao / Tự lấy → đặt đơn (COD)
        ↓
Quán nhận thông báo (có chuông) → Nhận đơn / Từ chối
        ↓ (không phản hồi sau 5 phút → EXPIRED, báo khách)
Đang chuẩn bị → Sẵn sàng (tự lấy) / Đang giao (quán giao)
        ↓
Hoàn thành
```

### Trạng thái đơn

| Từ                     | Sang                                   | Ai làm                      |
| ---------------------- | -------------------------------------- | --------------------------- |
| —                      | `PENDING`                              | Khách đặt đơn               |
| `PENDING`              | `ACCEPTED` / `REJECTED`                | Quán                        |
| `PENDING`              | `CANCELLED`                            | Khách (chỉ khi còn PENDING) |
| `PENDING`              | `EXPIRED`                              | Hệ thống (job trễ 5 phút)   |
| `ACCEPTED`             | `PREPARING`                            | Quán                        |
| `PREPARING`            | `READY` (tự lấy) / `DELIVERING` (giao) | Quán                        |
| `READY` / `DELIVERING` | `COMPLETED`                            | Quán                        |

Mọi lần đổi trạng thái đều phải: kiểm tra chuyển trạng thái có hợp lệ, ghi `order_status_logs`, phát sự kiện socket.

---

## 5. Database

```sql
users        (id, phone UNIQUE, name, password_hash,
              role ENUM('customer','merchant','admin'), created_at)

stores       (id, owner_id → users, name, slug UNIQUE, address, lat, lng, phone,
              fulfillment ENUM('delivery','pickup','both'),
              delivery_radius_km, delivery_fee, min_order,
              status ENUM('pending','approved','suspended'),
              is_accepting_orders BOOLEAN, created_at)

store_hours  (id, store_id, day_of_week 0-6, open_time, close_time)
              -- close_time < open_time = mở qua nửa đêm

categories   (id, store_id, name, sort_order)

menu_items   (id, store_id, category_id, name, description, price,
              image_url, is_available, sort_order)

option_groups(id, menu_item_id, name, min_select, max_select)
options      (id, group_id, name, extra_price)

orders       (id, code UNIQUE, customer_id, store_id, status,
              fulfillment ENUM('delivery','pickup'),
              delivery_address, lat, lng, customer_phone, note,
              subtotal, delivery_fee, total,
              payment_method ENUM('cod','bank_transfer'), payment_status,
              created_at, accepted_at, completed_at, cancel_reason)

order_items  (id, order_id, menu_item_id,
              name_snapshot, price_snapshot, quantity, options_snapshot JSONB)

order_status_logs (id, order_id, from_status, to_status, changed_by, created_at)
```

### Quy tắc quan trọng

- **Tiền** lưu bằng số nguyên (VND), không dùng float.
- **Giá trong đơn** luôn lấy từ snapshot `order_items`, không join về `menu_items`.
- **Tổng tiền** do server tính lại từ DB, không tin số tiền client gửi lên.
- **Múi giờ**: mọi logic giờ mở cửa tính theo `Asia/Ho_Chi_Minh`.

### Truy vấn "quán đang mở" (kể cả qua nửa đêm)

```sql
SELECT s.* FROM stores s
JOIN store_hours h ON h.store_id = s.id
WHERE s.status = 'approved' AND s.is_accepting_orders
AND (
  (h.open_time < h.close_time AND h.day_of_week = :today
     AND :now BETWEEN h.open_time AND h.close_time)
  OR (h.open_time > h.close_time AND h.day_of_week = :today
     AND :now >= h.open_time)
  OR (h.open_time > h.close_time AND h.day_of_week = :yesterday
     AND :now < h.close_time)
);
```

---

## 6. API chính

### Auth

- `POST /auth/register` – đăng ký bằng số điện thoại + mật khẩu
- `POST /auth/login` – trả access token + refresh token
- `POST /auth/refresh`
- `GET  /auth/me`

### Khách

- `GET  /stores?open_now=true&lat=&lng=` – danh sách quán
- `GET  /stores/:slug` – chi tiết quán + menu
- `POST /orders` – tạo đơn
- `GET  /orders/me` – lịch sử đơn
- `GET  /orders/:id`
- `POST /orders/:id/cancel`

### Chủ quán

- `POST/PATCH /merchant/store` – tạo / sửa quán
- `PUT  /merchant/store/hours`
- `PATCH /merchant/store/accepting` – bật/tắt nhận đơn
- CRUD `/merchant/categories`, `/merchant/menu-items`, `/merchant/option-groups`
- `PATCH /merchant/menu-items/:id/availability`
- `GET  /merchant/orders?status=`
- `PATCH /merchant/orders/:id/status`

### Admin

- `GET  /admin/stores?status=pending`
- `PATCH /admin/stores/:id/status`
- `GET  /admin/stats`

### Socket.IO

| Room         | Sự kiện                        |
| ------------ | ------------------------------ |
| `store:{id}` | `order:new`, `order:cancelled` |
| `order:{id}` | `order:status_changed`         |

---

## 7. Lộ trình làm việc

Đánh dấu `[x]` khi xong. Mỗi giai đoạn kết thúc bằng một bản chạy được.

### Giai đoạn 0 – Chuẩn bị (1–2 ngày)

> Đã có thêm: CI GitHub Actions, package `shared` với bảng chuyển trạng thái đơn và test.

- [x] Tạo repo GitHub `night-food`
- [ ] Bật bảo vệ nhánh `main` trên GitHub (Settings → Branches)
- [x] Khởi tạo monorepo (pnpm workspaces), thêm `apps/api`, `apps/web`, `packages/shared`
- [x] `docker-compose.yml` cho Postgres + Redis chạy local
- [x] ESLint + Prettier + Husky (lint trước khi commit)
- [x] `.env.example` đủ các biến cần thiết
- [x] README: cách chạy dự án local

### Giai đoạn 1 – Nền tảng và đăng nhập (tuần 1)

> Đổi từ Prisma sang **Drizzle ORM**: thuần TypeScript, migration là file SQL đọc được, không cần tải engine riêng.
> Giờ mở cửa lưu bằng số phút từ 00:00 (`open_minute`, `close_minute`) thay cho kiểu `time`.

- [x] Drizzle schema đầy đủ theo mục 5, chạy migration đầu tiên
- [x] Seed dữ liệu mẫu: 1 admin, 3 quán đã duyệt + 1 quán chờ duyệt, mỗi quán 10 món, có quán mở qua nửa đêm
- [x] Module Auth: đăng ký, đăng nhập, refresh token (xoay vòng, phát hiện dùng lại), guard theo vai trò
- [x] Giới hạn tần suất đăng nhập / đăng ký (chống dò mật khẩu)
- [x] Web: trang đăng nhập / đăng ký, lưu phiên, chuyển hướng theo vai trò
- [x] Test: unit (số điện thoại, trạng thái đơn) + e2e auth với database thật, CI chạy kèm Postgres
- [x] **Bản chạy được:** đăng nhập bằng 3 vai trò, mỗi vai trò vào đúng trang của mình

### Giai đoạn 2 – Phía quán và admin (tuần 2)

> Mỗi tài khoản chủ quán quản lý một quán. Quán mới tạo ở trạng thái chờ duyệt, vẫn soạn menu và giờ mở cửa được trong lúc chờ.

- [x] API + giao diện tạo / sửa quán (chọn vị trí trên bản đồ Leaflet, nút "Dùng vị trí hiện tại")
- [x] Cài giờ mở cửa theo từng ngày, hỗ trợ ca qua nửa đêm, tối đa 3 ca/ngày, nút "Áp dụng cho mọi ngày"
- [x] CRUD danh mục, món, nhóm tuỳ chọn, tuỳ chọn (có mẫu nhanh: Size, Topping, Mức cay)
- [x] Upload ảnh món (lưu local, kiểm tra đúng là ảnh bằng magic bytes, tối đa 2MB)
- [x] Bật/tắt món hết hàng, bật/tắt nhận đơn
- [x] Admin: danh sách quán theo trạng thái, duyệt / từ chối / tạm khoá / mở lại
- [x] Unit test cho hàm "quán đang mở" (đủ các ca: thường, qua đêm, đúng nửa đêm, Thứ 7 sang Chủ nhật, máy chủ khác múi giờ)
- [x] API công khai `GET /stores`, `GET /stores/:slug` + danh sách quán đơn giản trên trang chủ
- [x] **Bản chạy được:** chủ quán tự dựng xong menu, admin duyệt, quán hiện ra công khai

### Giai đoạn 3 – Phía khách và đặt đơn (tuần 3)

> Seed có thêm quán **Cơm Tấm 24/7** mở cả ngày để test đặt đơn bất cứ lúc nào.
> Trạng thái đơn tạm cập nhật bằng cách hỏi lại server mỗi 15 giây; giai đoạn 4 thay bằng realtime.

- [x] Trang chủ: danh sách quán, quán đang mở lên trước, nút "Gần tôi" sắp theo khoảng cách
- [x] Trang quán: menu theo danh mục, popup chọn tuỳ chọn món (bắt buộc / không bắt buộc, số lượng)
- [x] Giỏ hàng (lưu localStorage, chỉ chứa món của một quán, hỏi trước khi đổi quán, đồng bộ giữa các tab)
- [x] Trang thanh toán: chọn giao / tự lấy, địa chỉ + vị trí trên bản đồ, ghi chú, COD, server tính tiền trực tiếp
- [x] API tạo đơn: kiểm tra quán đang mở, món còn hàng, tuỳ chọn hợp lệ, đơn tối thiểu, bán kính giao, tính lại tiền
- [x] Chống spam: tối đa 3 đơn đang chờ mỗi khách, giới hạn 10 lần đặt / phút, chặn bấm đặt 2 lần
- [x] Trang chi tiết đơn (tiến trình, gọi quán) + lịch sử đơn
- [x] Huỷ đơn khi còn `PENDING` (an toàn khi quán nhận đơn cùng lúc)
- [x] **Bản chạy được:** khách đặt đơn trọn vẹn, đơn xuất hiện trong DB

### Giai đoạn 4 – Realtime và tác vụ nền (tuần 4)

> Chủ quán đăng nhập sẽ vào thẳng màn hình **Đơn hàng**. Chuông báo chạy ở mọi tab trong trang quản lý quán.
> Redis chết thì đặt đơn vẫn chạy bình thường; đơn quá hạn vẫn được huỷ nhờ quét DB mỗi phút.

- [x] Socket.IO gateway có xác thực JWT, join room theo vai trò (quán: `store:id`, khách: `user:id`)
- [x] Màn hình đơn của quán: đơn mới hiện ngay, chuông nhắc mỗi 5 giây khi còn đơn chờ, đếm ngược tự huỷ, nút Nhận / Từ chối (kèm lý do)
- [x] Cập nhật trạng thái đơn, ghi log, phát sự kiện cho khách; 2 người bấm cùng lúc chỉ 1 người thành công
- [x] BullMQ: job trễ 5 phút tự chuyển `EXPIRED` + quét định kỳ làm lưới an toàn
- [x] Tự kết nối lại khi rớt mạng / máy chủ khởi động lại, tải lại đơn để không sót
- [x] PWA: manifest, icon, service worker, cài lên màn hình chính
- [x] Web Push cho quán khi có đơn mới, cho khách khi đơn đổi trạng thái (cần VAPID key)
- [x] **Bản chạy được:** mở 2 điện thoại (khách + quán), đặt và xử lý đơn theo thời gian thực

### Giai đoạn R – Thêm / bớt tính năng và chỉnh sửa theo yêu cầu (lặp lại sau mỗi giai đoạn)

> Giai đoạn này không có ngày kết thúc: bất cứ lúc nào cũng có thể **thêm tính năng mới**, **bỏ tính năng không cần**
> hoặc **sửa phần đã làm**, kể cả giai đoạn đã tick xong.
> Mỗi yêu cầu đi theo quy trình ở **mục 8 → "Thêm / bớt tính năng và chỉnh sửa"** và được ghi vào **mục 11 – Nhật ký**.
> Muốn biết bỏ một tính năng thì ảnh hưởng tới đâu: xem **mục 10 – Danh sách tính năng**.

- [x] Có quy trình thêm tính năng, bỏ tính năng, sửa lỗi / thay đổi sau khi hoàn thành
- [x] Có danh sách tính năng hiện có kèm chỗ code nằm và phụ thuộc (mục 10)
- [x] Có nhật ký yêu cầu (mục 11) để biết đã đổi gì, vì sao, ở giai đoạn nào
- [ ] Sau giai đoạn 4: rà lại toàn bộ web, quyết định giữ / bỏ / thêm tính năng nào, ghi vào nhật ký
- [ ] Sau giai đoạn 5 (deploy): ghi lại các lỗi chỉ xuất hiện trên máy chủ thật
- [ ] Sau giai đoạn 6 (quán dùng thử): gom góp ý của chủ quán / khách thành các yêu cầu CR

### Giai đoạn 5 – Deploy lên domain thật (tuần 5)

> Hướng dẫn từng bước: **[DEPLOY.md](./DEPLOY.md)**. Phần cấu hình đã viết sẵn và kiểm tra; phần trên máy chủ thật bạn làm theo hướng dẫn.
> Dùng **Caddy** thay cho Nginx + certbot: tự xin và gia hạn HTTPS, tự chuyển tiếp WebSocket, ít cấu hình hơn (CR-007).

**Chuẩn bị (đã xong):**

- [x] Dockerfile cho API và Web (build nhiều tầng, chạy bằng user thường, có healthcheck)
- [x] `docker-compose.prod.yml`: Postgres, Redis, API, Web, Caddy, sao lưu; database không mở cổng ra ngoài
- [x] Caddy reverse proxy: `domain.com` → web, `api.domain.com` → api + WebSocket, HTTPS tự động, header bảo mật
- [x] Sao lưu Postgres mỗi ngày 03:30 (`pg_dump`), giữ 7 ngày, tự sao lưu trước mỗi lần deploy; đã thử khôi phục
- [x] Script cài VPS: user riêng, Docker, swap 2GB, tường lửa (22, 80, 443), tự vá bảo mật, fail2ban, tắt đăng nhập root
- [x] Script deploy: lấy code mới → sao lưu → build → khởi động lại → chờ healthcheck → dọn image cũ
- [x] GitHub Actions: lint + test khi mở PR, tự deploy khi CI trên `main` xanh
- [x] Lệnh tạo tài khoản admin trên máy chủ thật (seed bị chặn khi chạy production)

**Trên máy chủ thật (bạn làm theo DEPLOY.md):**

> Chọn **mức 1 – miễn phí**: Oracle Cloud Always Free + tên miền DuckDNS (DEPLOY.md, Phần A).
> Khi có quán thật dùng (giai đoạn 6) sẽ cân nhắc chuyển sang VPS trả phí + tên miền thật.

- [ ] Đăng ký Oracle Cloud (Home Region Singapore), tạo máy A1 2 OCPU / 12 GB – Phần A2–A3
- [ ] Mở cổng 80/443 ở Security List, tạo tên miền DuckDNS – A4–A5
- [ ] Chạy `server-setup.sh` – A6
- [ ] Clone repo, điền `.env.production`, chạy `bash deploy/deploy.sh` lần đầu – bước 3–5
- [ ] Tạo tài khoản admin – bước 6
- [ ] Thêm 3 secret GitHub để tự deploy – bước 8
- [ ] Theo dõi uptime bằng UptimeRobot – bước 9
- [ ] (Tuỳ chọn) Theo dõi lỗi bằng Sentry
- [ ] **Bản chạy được:** truy cập qua HTTPS trên domain thật, đặt và nhận đơn trên 2 điện thoại thật

### Giai đoạn 6 – Thử nghiệm với quán thật (tuần 6)

- [ ] Gặp 2–3 quán quen, nhập menu giúp họ
- [ ] Hướng dẫn chủ quán cài PWA và bật thông báo
- [ ] Theo dõi đơn thật trong 1–2 tuần, ghi lại lỗi và góp ý
- [ ] Sửa các lỗi ưu tiên cao

### Sau MVP (chọn theo góp ý thực tế)

- [ ] OTP xác thực số điện thoại, giới hạn COD cho tài khoản mới
- [ ] Thanh toán chuyển khoản bằng VietQR, tự đối soát (Casso / SePay)
- [ ] Đánh giá quán và món
- [ ] Thống kê doanh thu cho chủ quán
- [ ] Tìm kiếm món theo tên
- [ ] Gom đơn theo khung giờ (mô hình C)

---

## 8. Quy trình làm việc hằng ngày

### Git

- Nhánh: `main` (luôn deploy được), làm việc trên `feat/...`, `fix/...`, `chore/...`
- Commit theo Conventional Commits: `feat(order): tự huỷ đơn quá hạn`
- Mỗi tính năng một Pull Request, tự review lại diff trước khi merge
- Không commit file `.env`

### Một vòng làm một tính năng

1. Chọn một mục `[ ]` trong lộ trình, tạo nhánh mới
2. Viết hoặc cập nhật schema / API trước, rồi mới làm giao diện
3. Viết test cho phần logic (tính tiền, chuyển trạng thái, giờ mở cửa)
4. Chạy thử tay trên điện thoại (giao diện mobile là chính)
5. Mở PR, CI xanh thì merge
6. Đánh dấu `[x]` trong file này

### Thêm / bớt tính năng và chỉnh sửa (sau khi một giai đoạn đã xong)

Áp dụng khi muốn **thêm**, **bỏ** hoặc **sửa** bất cứ phần nào, kể cả phần đã đánh dấu `[x]`. Mục tiêu: thay đổi nhanh mà không làm hỏng phần đang chạy.

**Bước 1 – Ghi lại yêu cầu.** Thêm một dòng vào nhật ký (mục 11) với mã `CR-<số>`, ghi rõ:
hiện tại đang thế nào → muốn thành thế nào (hoặc thêm / bỏ tính năng gì), ai yêu cầu, thuộc giai đoạn nào.

**Bước 2 – Phân loại** để biết làm gấp hay để sau:

| Loại              | Ví dụ                                          | Xử lý                                                        |
| ----------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| 🔴 Lỗi chặn       | Không đặt được đơn, API không chạy             | Làm ngay, nhánh `fix/...`                                    |
| 🟠 Lỗi thường     | Chữ đỏ không mất, nút kẹt                      | Làm trong ngày, nhánh `fix/...`                              |
| 🟡 Thay đổi       | Đổi cách hiển thị, đổi luồng, đổi chữ          | Xếp vào giai đoạn đang làm, nhánh `change/...`               |
| ➕ Thêm tính năng | Thêm mã giảm giá, đánh giá quán, chat với quán | Làm theo **"Thêm một tính năng"** bên dưới, nhánh `feat/...` |
| ➖ Bỏ tính năng   | Bỏ ảnh món, bỏ giao hàng chỉ giữ tự lấy        | Làm theo **"Bỏ một tính năng"** bên dưới, nhánh `remove/...` |

**Bước 3 – Đánh giá ảnh hưởng** trước khi sửa, trả lời nhanh 4 câu:

- [ ] Có đổi **database** không? → cần migration mới (`pnpm db:generate`), không sửa migration cũ
- [ ] Có đổi **API** (đường dẫn, dữ liệu trả về) không? → sửa cả web và test e2e đi kèm
- [ ] Có đụng **package shared** (trạng thái đơn, giờ mở cửa…) không? → ảnh hưởng cả API lẫn web
- [ ] Có làm **dữ liệu cũ** sai không (đơn cũ, quán cũ)? → cần bước chuyển dữ liệu

**Bước 4 – Làm trên nhánh riêng**, không sửa thẳng `main`:

```bash
git checkout main && git pull
git checkout -b fix/cr-007-nut-ket          # hoặc change/... feat/...
```

Viết **test tái hiện lỗi trước** (test phải đỏ), sửa code, chạy lại cho xanh.

**Bước 5 – Kiểm tra lại toàn bộ**, không chỉ phần vừa sửa:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build
```

Rồi tự bấm thử lại luồng chính của giai đoạn bị ảnh hưởng trên điện thoại (xem dòng **"Bản chạy được"** của giai đoạn đó).

**Bước 6 – Gộp và cập nhật tài liệu**

- Commit theo mã yêu cầu: `fix(order): CR-007 mở khoá nút sau khi đổi trạng thái`
- Mở PR, CI xanh thì merge vào `main`
- Cập nhật nhật ký (mục 11): trạng thái ✅, ngày xong, commit
- Thêm / bỏ tính năng: cập nhật luôn **Danh sách tính năng** (mục 10)
- Nếu yêu cầu làm thay đổi kế hoạch: sửa luôn mô tả giai đoạn liên quan trong file này
  (ví dụ thêm dòng ghi chú `> Đổi ... theo CR-007`), **không xoá dấu `[x]` cũ**

**Bước 7 – Nếu đã deploy:** deploy lại, kiểm tra trên domain thật. Sửa database trên máy chủ thật thì **sao lưu trước** (`pg_dump`).

> Nhiều yêu cầu nhỏ cùng loại có thể gom vào một nhánh, nhưng mỗi yêu cầu vẫn có dòng riêng trong nhật ký.

#### ➕ Thêm một tính năng

1. Viết 2–3 câu mô tả: ai dùng, làm được gì, "xong" trông như thế nào. Ghi vào nhật ký (mục 11).
2. Đặt tính năng vào một giai đoạn trong lộ trình (thêm dòng `- [ ]` mới), hoặc vào "Sau MVP" nếu chưa gấp.
3. Làm theo thứ tự: **database** (migration mới) → **API** + test e2e → **giao diện** → bấm thử trên điện thoại.
4. Thêm một dòng vào **Danh sách tính năng** (mục 10): code nằm ở đâu, phụ thuộc gì.
5. Cập nhật README nếu có biến môi trường, lệnh hay API mới.

#### ➖ Bỏ một tính năng

Bỏ theo 2 bước, **ẩn trước, xoá sau**, để lỡ cần lại thì bật lại được ngay:

1. Xem **Danh sách tính năng** (mục 10): tính năng nào **phụ thuộc** vào cái định bỏ? Ví dụ bỏ "Giờ mở cửa" thì "Đặt đơn" cũng phải sửa theo.
2. **Bước ẩn:** gỡ nút / trang / mục menu trên giao diện, API trả lỗi rõ ràng (hoặc bỏ route). **Chưa xoá dữ liệu.** Dùng thử vài ngày.
3. **Bước xoá:** khi chắc không cần nữa thì xoá code API, giao diện, test đi kèm; chạy `pnpm lint` để tìm import thừa.
4. **Database:** chỉ xoá cột / bảng bằng một **migration mới**, sau khi đã sao lưu. Dữ liệu đơn cũ (bản chụp món, giá…) **giữ nguyên**, không sửa ngược lịch sử.
5. Trong `plan.md`: không xoá dấu `[x]` cũ, thêm ghi chú `> Đã bỏ theo CR-xxx` dưới dòng đó; đổi trạng thái tính năng ở mục 10 thành ❌.

### Định nghĩa "xong" (Definition of Done)

- Chạy đúng trên mobile và desktop
- Có kiểm tra dữ liệu đầu vào (class-validator ở API, zod ở form)
- Có xử lý lỗi và trạng thái đang tải trên giao diện
- Logic quan trọng có test
- Không còn lỗi lint, không còn `console.log` thừa

---

## 9. Rủi ro và cách xử lý

| Rủi ro                     | Cách xử lý                                                                  |
| -------------------------- | --------------------------------------------------------------------------- |
| Không có quán tham gia     | Bắt đầu với quán quen, nhập menu giúp, miễn phí giai đoạn đầu               |
| Quán quên xác nhận đơn     | Âm thanh lặp lại, Web Push, tự huỷ sau 5 phút                               |
| Đơn ảo, bom hàng           | OTP, giới hạn COD cho tài khoản mới, cho quán chặn khách                    |
| Sai giờ mở cửa qua nửa đêm | Unit test đủ ca, luôn dùng múi giờ `Asia/Ho_Chi_Minh`                       |
| Mất dữ liệu                | Sao lưu hằng ngày, thử khôi phục ít nhất một lần                            |
| Lộ thông tin khách         | HTTPS, không trả số điện thoại khách cho quán khác, giới hạn tốc độ request |

---

## 10. Danh sách tính năng

Dùng khi muốn thêm / bỏ: biết ngay code nằm ở đâu và bỏ cái này thì kéo theo cái gì.
Trạng thái: ✅ đang dùng · ⏸ đang ẩn · ❌ đã bỏ

| Tính năng                                             | Code chính                                                                                | Phụ thuộc vào        | Bỏ được không?                                     | Trạng thái |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------------- | ---------- |
| Đăng nhập / đăng ký (3 vai trò)                       | `api/src/auth`, `web/src/lib/auth.tsx`, `web/src/app/(auth)`                              | —                    | ❌ Nền tảng, mọi thứ cần                           | ✅         |
| Tạo / sửa quán + bản đồ                               | `api/src/stores`, `web/src/components/merchant/store-form.tsx`                            | Đăng nhập            | ❌ Cốt lõi                                         | ✅         |
| Giờ mở cửa (ca qua đêm)                               | `shared/src/opening-hours.ts`, `web/src/app/merchant/hours`                               | Quán                 | ⚠️ Bỏ thì phải đổi luật "quán đang mở" khi đặt đơn | ✅         |
| Menu: danh mục, món                                   | `api/src/menu`, `web/src/app/merchant/menu`                                               | Quán                 | ❌ Cốt lõi                                         | ✅         |
| Tuỳ chọn món (size, topping)                          | `menu.dto.ts`, `item-form.tsx`, `option-picker.tsx`, `orders/pricing.ts`                  | Menu                 | ✅ Được (đơn cũ vẫn giữ bản chụp)                  | ✅         |
| Ảnh món (upload)                                      | `api/src/uploads`, `item-form.tsx`                                                        | Menu                 | ✅ Được                                            | ✅         |
| Admin duyệt quán                                      | `api/src/admin`, `web/src/app/admin`                                                      | Quán                 | ⚠️ Bỏ thì quán mới phải tự động được duyệt         | ✅         |
| Danh sách quán + "Gần tôi"                            | `stores.service.ts` (`listPublic`), `web/src/components/store-list.tsx`                   | Quán, giờ mở cửa     | ✅ "Gần tôi" bỏ riêng được                         | ✅         |
| Giỏ hàng                                              | `web/src/lib/cart.tsx`, `web/src/app/cart`                                                | Menu                 | ❌ Cốt lõi                                         | ✅         |
| Giao hàng (phí ship, bán kính)                        | `orders/pricing.ts`, `cart/page.tsx`, `store-form.tsx`                                    | Quán, bản đồ         | ✅ Được, chỉ giữ tự đến lấy                        | ✅         |
| Tự đến lấy                                            | `orders/pricing.ts`, `cart/page.tsx`                                                      | Quán                 | ✅ Được, chỉ giữ giao hàng                         | ✅         |
| Đặt đơn COD + chống spam                              | `api/src/orders`                                                                          | Giỏ hàng, giờ mở cửa | ❌ Cốt lõi                                         | ✅         |
| Khách huỷ đơn                                         | `orders.service.ts` (`cancelByCustomer`), `orders/[id]/page.tsx`                          | Đặt đơn              | ✅ Được                                            | ✅         |
| Lịch sử đơn của khách                                 | `web/src/app/orders/page.tsx`                                                             | Đặt đơn              | ✅ Được                                            | ✅         |
| Màn hình đơn của quán                                 | `merchant-orders.controller.ts`, `web/src/app/merchant/orders`                            | Đặt đơn              | ❌ Không có thì quán không nhận được đơn           | ✅         |
| Realtime (Socket.IO)                                  | `api/src/realtime`, `web/src/lib/socket.ts`                                               | Đăng nhập            | ⚠️ Bỏ thì quay về hỏi lại server định kỳ           | ✅         |
| Chuông báo đơn mới                                    | `web/src/lib/chime.ts`, `orders-context.tsx`                                              | Realtime             | ✅ Được                                            | ✅         |
| Tự huỷ đơn sau 5 phút                                 | `orders/order-expiry*.ts` (BullMQ + quét DB)                                              | Đặt đơn, Redis       | ⚠️ Bỏ thì đơn có thể treo "chờ" mãi                | ✅         |
| Thông báo đẩy (Web Push)                              | `api/src/push`, `web/src/lib/push.ts`, `public/sw.js`                                     | Đăng nhập            | ✅ Được (hoặc chỉ cần không đặt VAPID key)         | ✅         |
| Deploy production (Docker, Caddy, sao lưu, tự deploy) | `apps/*/Dockerfile`, `docker-compose.prod.yml`, `deploy/`, `.github/workflows/deploy.yml` | —                    | ❌ Cần để web chạy thật                            | ✅         |
| Cài như app (PWA)                                     | `web/src/app/manifest.ts`, `public/icons`, `public/sw.js`                                 | —                    | ✅ Được (giữ `sw.js` nếu còn dùng thông báo đẩy)   | ✅         |

## 11. Nhật ký yêu cầu chỉnh sửa

Trạng thái: 📝 mới · 🔧 đang làm · ✅ xong · ⏸ để sau · ❌ không làm

| Mã     | Giai đoạn | Loại          | Hiện tại → Mong muốn (hoặc thêm / bỏ gì)                                       | Trạng thái | Ghi chú                                                |
| ------ | --------- | ------------- | ------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------ |
| CR-001 | 0         | 🔴 Lỗi chặn   | API không chạy sau khi giải nén (`Cannot find module dist/main`) → chạy được   | ✅         | Bỏ `incremental` trong `apps/api/tsconfig.json`        |
| CR-002 | 1         | 🟡 Thay đổi   | Prisma (không tải được engine) → Drizzle ORM                                   | ✅         | Ghi chú ở giai đoạn 1                                  |
| CR-003 | 2         | 🟠 Lỗi thường | Chọn vị trí trên bản đồ xong vẫn báo "chưa chọn vị trí" → lỗi tự mất           | ✅         | Áp dụng cho mọi form: sửa ô nào, lỗi ô đó mất          |
| CR-004 | 3         | 🟠 Lỗi thường | Bản đồ ở trang thanh toán đè lên thanh menu khi cuộn → nằm dưới                | ✅         |                                                        |
| CR-005 | 4         | 🟠 Lỗi thường | Bấm "Nhận đơn" xong nút bước tiếp kẹt "Đang xử lý…" → bấm tiếp được            | ✅         |                                                        |
| CR-006 | 4         | 🟠 Lỗi thường | Tắt API bị treo khi Redis không chạy → tắt trong vài giây                      | ✅         |                                                        |
| CR-007 | 5         | 🟡 Thay đổi   | Nginx + certbot → Caddy (HTTPS tự động, ít cấu hình)                           | ✅         | Ghi chú ở giai đoạn 5                                  |
| CR-008 | 5         | 🟠 Lỗi thường | `deploy.sh` tự ghi đè chính nó khi lấy code mới → chạy lại bằng bản mới tải về | ✅         | Phát hiện khi chạy thử deploy                          |
| CR-009 | 5         | 🟡 Thay đổi   | Deploy trên VPS trả phí → mức miễn phí: Oracle Cloud + DuckDNS                 | ✅         | `server-setup.sh` tự nhận máy Oracle; DEPLOY.md Phần A |
| CR-010 |           |               |                                                                                | 📝         | _Yêu cầu tiếp theo ghi vào đây_                        |
