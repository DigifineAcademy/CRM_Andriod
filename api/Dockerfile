# Build context: the repository root (see docker-compose.yml)

# 1. Web version of the app (served by the API at /app)
FROM node:22-slim AS web
WORKDIR /repo/mobile
COPY mobile/package*.json ./
RUN npm ci
COPY mobile/ ./
RUN npx expo export --platform web --output-dir /repo/web-dist

# 2. API
FROM node:22-slim AS build
WORKDIR /app
COPY api/package*.json ./
RUN npm ci
COPY api/prisma ./prisma
COPY api/prisma.config.ts api/tsconfig.json ./
COPY api/src ./src
RUN DATABASE_URL=mysql://x:x@localhost:3306/x npx prisma generate && npx tsc -p tsconfig.json

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY api/package*.json ./
RUN npm ci --omit=dev && npm install --no-save prisma@7.10.1 tsx
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/generated ./src/generated
COPY api/prisma ./prisma
COPY api/prisma.config.ts api/tsconfig.json ./
COPY api/src ./src
COPY --from=web /repo/web-dist ./public/app
EXPOSE 4000
# apply pending migrations, then start
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
