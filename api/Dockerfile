FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json ./
COPY src ./src
RUN DATABASE_URL=mysql://x:x@localhost:3306/x npx prisma generate && npx tsc -p tsconfig.json

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm install --no-save prisma@7.10.1 tsx
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/generated ./src/generated
COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json ./
COPY src ./src
EXPOSE 4000
# apply pending migrations, then start
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
