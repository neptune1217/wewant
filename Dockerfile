# 춘천시 위원회·위원 통합관리 — 운영용 이미지
#   runner : 웹 화면 (next start, standalone)
#   tools  : DB 마이그레이션·초기 데이터·비상 명령 (prisma, tsx 포함)
# 빌드: docker compose build   (인터넷이 되는 PC에서. 내부망 서버로 옮기는 방법은 docs/운영매뉴얼.md)

FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ── 의존성 ──
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ── 빌드 ──
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# prisma.config.ts가 DATABASE_URL을 읽으므로 빌드 때만 가짜 값을 준다 (실제 접속은 실행할 때)
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN npx prisma generate && npm run build && mkdir -p public

# ── 도구 (마이그레이션·시드·잠금 해제) ──
FROM builder AS tools
ENV NODE_ENV=production
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed"]

# ── 웹 화면 ──
FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 TZ=Asia/Seoul
RUN addgroup -S app && adduser -S app -G app && apk add --no-cache tzdata
COPY --from=builder --chown=app:app /app/.next/standalone ./
COPY --from=builder --chown=app:app /app/.next/static ./.next/static
COPY --from=builder --chown=app:app /app/public ./public
USER app
EXPOSE 3000
CMD ["node", "server.js"]
