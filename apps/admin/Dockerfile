# syntax=docker/dockerfile:1
# Build from the repo root: docker build -f apps/admin/Dockerfile .
FROM node:24-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY . .
# Vite bakes these into the static bundle.
ARG VITE_API_URL
ARG VITE_SITE_URL
ARG VITE_SENTRY_DSN
ARG VITE_SENTRY_ENVIRONMENT
ENV VITE_API_URL=$VITE_API_URL VITE_SITE_URL=$VITE_SITE_URL VITE_SENTRY_DSN=$VITE_SENTRY_DSN VITE_SENTRY_ENVIRONMENT=$VITE_SENTRY_ENVIRONMENT
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm --filter @kcom/admin... build
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY apps/admin/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/admin/dist /usr/share/nginx/html
ENV PORT=8080
EXPOSE 8080
