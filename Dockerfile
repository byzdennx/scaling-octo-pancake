FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY migrations ./migrations
COPY src ./src
COPY public ./public
EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && npm start"]
