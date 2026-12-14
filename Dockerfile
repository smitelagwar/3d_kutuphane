# Production Dockerfile for MimarKatalog (Express + Vite + Three.js GLB Engine)
# Ready for Google Cloud Run, Railway, Render, Fly.io, or VPS deployment.

FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* bun.lock* ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src ./src
COPY --from=builder /app/MASTER.md ./MASTER.md
COPY --from=builder /app/SYSTEM_KNOWLEDGE_BASE.json ./SYSTEM_KNOWLEDGE_BASE.json
COPY --from=builder /app/README.md ./README.md
COPY --from=builder /app/ARCHITECTURE.md ./ARCHITECTURE.md
COPY --from=builder /app/AI_MODEL_FETCH_GUIDE.md ./AI_MODEL_FETCH_GUIDE.md
COPY --from=builder /app/MUHENDISLIK_SITE_INTEGRATION.md ./MUHENDISLIK_SITE_INTEGRATION.md

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npx", "tsx", "server.ts"]
