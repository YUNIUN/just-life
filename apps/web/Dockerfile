FROM node:22-bookworm-slim AS build

WORKDIR /repo
RUN npm install -g pnpm@11.6.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --config.minimum-release-age=0

COPY apps/web apps/web

ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN cd apps/web \
  && ./node_modules/.bin/tsc --noEmit \
  && ./node_modules/.bin/vite build

FROM nginx:stable-alpine

COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

EXPOSE 443
