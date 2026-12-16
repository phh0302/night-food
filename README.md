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
pnpm dev                    # chạy API + Web cùng lúc
```

- Web: http://localhost:3000 (trang chủ hiện "API: đang chạy" là ổn)
- API: http://localhost:4000/health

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

## Quy ước Git

- Nhánh: `feat/...`, `fix/...`, `chore/...`, merge vào `main` qua Pull Request
- Commit theo Conventional Commits, ví dụ: `feat(order): tự huỷ đơn quá hạn`
