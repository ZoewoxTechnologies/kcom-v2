# syntax=docker/dockerfile:1
# Build from the repo root: docker build -f apps/web/Dockerfile .
FROM node:24-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY . .
# The browser calls this API for search and the contact form, so it is baked into the build.
ARG PUBLIC_API_URL
ENV PUBLIC_API_URL=$PUBLIC_API_URL
# Turnstile site key for the signup and contact forms (public, build-time).
ARG PUBLIC_TURNSTILE_SITE_KEY
ENV PUBLIC_TURNSTILE_SITE_KEY=$PUBLIC_TURNSTILE_SITE_KEY
# Optional analytics and browser error reporting (public, build-time; empty disables).
ARG PUBLIC_POSTHOG_KEY
ARG PUBLIC_POSTHOG_HOST
ARG PUBLIC_SENTRY_DSN
ARG PUBLIC_SENTRY_ENVIRONMENT
ENV PUBLIC_POSTHOG_KEY=$PUBLIC_POSTHOG_KEY PUBLIC_POSTHOG_HOST=$PUBLIC_POSTHOG_HOST PUBLIC_SENTRY_DSN=$PUBLIC_SENTRY_DSN PUBLIC_SENTRY_ENVIRONMENT=$PUBLIC_SENTRY_ENVIRONMENT
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm --filter @kcom/web... build
RUN pnpm --filter @kcom/web deploy --prod /out && cp -r apps/web/dist /out/dist

FROM node:24-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 8080
CMD ["node", "dist/server/entry.mjs"]
