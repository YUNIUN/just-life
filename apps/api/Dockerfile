FROM node:22-bookworm-slim AS build

WORKDIR /repo
RUN npm install -g pnpm@11.6.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --config.minimum-release-age=0

COPY apps/api apps/api
RUN cd apps/api && ./node_modules/.bin/tsc -p tsconfig.json

FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app/apps/api

# 视频转码依赖 ffmpeg / ffprobe
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /repo/node_modules /app/node_modules
COPY --from=build /repo/apps/api/node_modules /app/apps/api/node_modules
COPY --from=build /repo/apps/api/dist /app/apps/api/dist
COPY --from=build /repo/apps/api/drizzle /app/apps/api/drizzle
COPY --from=build /repo/apps/api/package.json /app/apps/api/package.json
COPY --from=build /repo/apps/api/drizzle.config.ts /app/apps/api/drizzle.config.ts

USER node
EXPOSE 4370
CMD ["node", "dist/server.js"]
