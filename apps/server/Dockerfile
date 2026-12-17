# syntax=docker/dockerfile:1
# Build context = repo root:  docker build -f apps/server/Dockerfile .

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /repo

# ---- deps: ติดตั้งเฉพาะ server และ workspace deps ของมัน ----
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/server/package.json apps/server/
COPY packages/game-core/package.json packages/game-core/
COPY packages/tsconfig/package.json packages/tsconfig/
RUN pnpm install --frozen-lockfile --filter "@vocab-battle/server..."

# ---- build ----
FROM deps AS build
COPY packages packages
COPY apps/server apps/server
RUN pnpm --filter @vocab-battle/server db:generate \
 && pnpm --filter @vocab-battle/server build

# ---- runtime ----
# TODO: ลดขนาด image ด้วย `pnpm deploy --prod` เมื่อ dependency นิ่งแล้ว
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /repo /repo
WORKDIR /repo/apps/server
EXPOSE 4000
CMD ["node", "dist/server.js"]
