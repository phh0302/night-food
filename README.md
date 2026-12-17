# Night Food 🌙

Web đặt đồ ăn đêm: quán tự đăng menu, khách đặt đơn, quán tự giao hoặc khách đến lấy.
Kế hoạch chi tiết xem ở [plan.md](./plan.md).

## Cấu trúc

```
apps/api         NestJS – REST API + Socket.IO (cổng 4000)
apps/web         Next.js – giao diện khách / quán / admin (cổng 3000)
packages/shared  Enum, bảng trạng thái đơn, hằng số dùng chung
docker/          Cấu hình Postgres (sau này thêm Nginx)
```

## Yêu cầu

- Node.js 22 (xem `.nvmrc`)
- pnpm 10: `npm i -g pnpm` hoặc `corepack enable`
- Docker Desktop (để chạy Postgres + Redis)

## Chạy lần đầu

```bash
pnpm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
pnpm db:up                  # bật Postgres + Redis bằng Docker
pnpm db:migrate             # tạo bảng
pnpm db:seed                # tạo dữ liệu mẫu (xoá dữ liệu cũ!)
pnpm dev                    # chạy API + Web cùng lúc
```

- Web: http://localhost:3000 (trang chủ hiện API và Database "đang chạy" là ổn)
- API: http://localhost:4000/health

## Tài khoản mẫu (sau khi `pnpm db:seed`)

Mật khẩu chung: `123456`

| Vai trò  | Số điện thoại | Ghi chú                                      |
| -------- | ------------- | -------------------------------------------- |
| Admin    | 0900000000    |                                              |
| Chủ quán | 0911111111    | Cháo Lòng Cô Lan (20:00 → 03:00)             |
| Chủ quán | 0922222222    | Mì Cay Đêm (18:00 → 23:30)                   |
| Chủ quán | 0933333333    | Bánh Mì Chảo Chú Bảy (22:00 → 05:00)         |
| Chủ quán | 0944444444    | Ốc Đêm Chị Hoa (đang chờ duyệt)              |
| Chủ quán | 0955555555    | Cơm Tấm 24/7 (mở cả ngày, tiện test đặt đơn) |
| Khách    | 0988888888    |                                              |

## Lệnh thường dùng

| Lệnh                                 | Tác dụng                              |
| ------------------------------------ | ------------------------------------- |
| `pnpm dev`                           | Chạy API + Web chế độ dev             |
| `pnpm dev:api` / `pnpm dev:web`      | Chạy riêng từng app                   |
| `pnpm db:up` / `pnpm db:down`        | Bật / tắt Postgres + Redis            |
| `pnpm lint` / `pnpm lint:fix`        | Kiểm tra / tự sửa lỗi ESLint          |
| `pnpm format`                        | Định dạng code bằng Prettier          |
| `pnpm typecheck`                     | Kiểm tra kiểu TypeScript toàn bộ repo |
| `pnpm --filter @night-food/api test` | Chạy test API                         |
| `pnpm build`                         | Build toàn bộ                         |

Khi commit, Husky tự chạy ESLint + Prettier trên các file đã thay đổi.
CI trên GitHub Actions chạy lint, typecheck, test và build cho mỗi PR.

## Đăng nhập hoạt động thế nào

- **Access token** (JWT, 15 phút) chỉ nằm trong bộ nhớ của trang web, gửi kèm header `Authorization`.
- **Refresh token** (30 ngày) nằm trong cookie `httpOnly`, JavaScript không đọc được.
- Mỗi lần refresh sẽ đổi sang token mới. Nếu token cũ bị dùng lại sau hơn 1 phút → coi như bị đánh cắp, thu hồi mọi phiên của tài khoản đó.
- Mọi route API mặc định cần đăng nhập. Route công khai dùng `@Public()`, giới hạn vai trò dùng `@Roles('merchant')`.

## Đưa lên Internet

Xem **[DEPLOY.md](./DEPLOY.md)**: mua domain, cài VPS, HTTPS tự động, sao lưu, tự deploy từ GitHub.

| File                                         | Dùng để                                |
| -------------------------------------------- | -------------------------------------- |
| `apps/api/Dockerfile`, `apps/web/Dockerfile` | Đóng gói API và Web thành image Docker |
| `docker-compose.prod.yml`                    | Chạy toàn bộ hệ thống trên VPS         |
| `deploy/Caddyfile`                           | Reverse proxy + HTTPS tự động          |
| `deploy/server-setup.sh`                     | Cài VPS Ubuntu mới (chạy 1 lần)        |
| `deploy/deploy.sh`                           | Cập nhật lên code mới nhất             |
| `deploy/backup.sh`                           | Sao lưu database                       |
| `.env.production.example`                    | Mẫu cấu hình máy chủ thật              |

## Realtime, tự huỷ đơn và thông báo

- **Realtime (Socket.IO):** trình duyệt kết nối kèm access token. Chủ quán nhận `order:new` và `order:updated` của quán mình, khách nhận `order:updated` của đơn mình.
- **Tự huỷ đơn:** đặt đơn xong, một job trễ trong BullMQ (Redis) sẽ chuyển đơn sang `EXPIRED` nếu sau `ORDER_ACCEPT_TIMEOUT_SECONDS` (mặc định 300) quán vẫn chưa nhận. Thêm một vòng quét DB mỗi phút, phòng khi Redis tạm chết.
- **Thông báo đẩy:** chạy `pnpm push:keys`, dán 2 dòng `VAPID_...` vào `.env`, khởi động lại API. Sau đó vào trang Đơn hàng của quán, bấm "Thông báo khi tắt màn hình".
  - Android / máy tính: dùng được ngay trên Chrome, Edge.
  - iPhone: phải bấm Chia sẻ → "Thêm vào MH chính", mở app từ màn hình chính rồi mới bật được (giới hạn của iOS).
- **Cài như app (PWA):** trên điện thoại mở web → menu trình duyệt → "Thêm vào màn hình chính".

## API chính

| Ai dùng          | Đường dẫn                                                                                                                                                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ai cũng gọi được | `GET /health`, `GET /stores?lat=&lng=`, `GET /stores/:slug`, `POST /orders/quote`, `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`                                                                                             |
| Đã đăng nhập     | `GET /auth/me`, `GET /orders/:id` (khách của đơn, chủ quán của đơn, admin)                                                                                                                                                                           |
| Khách            | `POST /orders`, `GET /orders/me`, `POST /orders/:id/cancel`                                                                                                                                                                                          |
| Chủ quán (đơn)   | `GET /merchant/orders?scope=active\|history`, `PATCH /merchant/orders/:id/status`                                                                                                                                                                    |
| Thông báo đẩy    | `GET /push/public-key`, `POST /push/subscribe`, `DELETE /push/subscribe`                                                                                                                                                                             |
| Chủ quán         | `GET/POST/PATCH /merchant/store`, `PATCH /merchant/store/accepting`, `PUT /merchant/store/hours`, `GET /merchant/menu`, CRUD `/merchant/categories`, `/merchant/menu-items`, `PATCH /merchant/menu-items/:id/availability`, `POST /merchant/uploads` |
| Admin            | `GET /admin/stores?status=`, `PATCH /admin/stores/:id/status`                                                                                                                                                                                        |

Ảnh tải lên được lưu ở `apps/api/uploads/` (không commit lên git) và phục vụ tại `/uploads/...`.

## Quy ước Git

- Nhánh: `feat/...`, `fix/...`, `chore/...`, merge vào `main` qua Pull Request
- Commit theo Conventional Commits, ví dụ: `feat(order): tự huỷ đơn quá hạn`
