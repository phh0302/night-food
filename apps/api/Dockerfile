# syntax=docker/dockerfile:1
# Image cho API (NestJS). Build từ thư mục gốc monorepo:
#   docker build -f apps/api/Dockerfile -t night-food-api .

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /repo

# ---------- 1. Cài thư viện (tách riêng để Docker cache khi chỉ sửa code) ----------
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts

# ---------- 2. Build ----------
FROM deps AS build
COPY . .
RUN pnpm --filter @night-food/shared build \
 && pnpm --filter @night-food/api build \
 # Gom API + thư viện production (không có devDependencies) vào /out
 && pnpm --filter @night-food/api deploy --legacy --prod /out \
 && cp -r apps/api/dist apps/api/drizzle /out/

# ---------- 3. Image chạy thật: chỉ có code đã build ----------
FROM node:22-alpine AS runner
ENV NODE_ENV=production TZ=Asia/Ho_Chi_Minh
RUN apk add --no-cache tzdata wget
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# Thư mục ảnh tải lên (gắn volume khi chạy để không mất ảnh khi cập nhật)
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health | grep -q '"database":"ok"' || exit 1
# Chạy migration trước, xong mới mở API
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/main.js"]
