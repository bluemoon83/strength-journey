FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html ./
COPY src ./src
RUN npm run build:ha

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist-ha ./dist-ha
COPY package.json ./
COPY home-assistant/server.mjs ./home-assistant/
COPY src/utils/backup.js ./src/utils/
ENV NODE_ENV=production
CMD ["node", "home-assistant/server.mjs"]
