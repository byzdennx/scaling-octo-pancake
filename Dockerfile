FROM node:20-alpine AS deps

WORKDIR /app

COPY package*.json ./

RUN npm install --omit=dev

FROM node:20-alpine

ENV NODE_ENV=production
ENV TZ=Asia/Jakarta

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules

COPY package.json ./
COPY src ./src
COPY public ./public

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health || exit 1

CMD ["node", "src/server.js"]
