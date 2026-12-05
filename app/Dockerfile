# The bundle is platform-independent, so build it natively even for a
# cross-platform image; only the small runtime stage is per-architecture.
FROM --platform=$BUILDPLATFORM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.28.2 --activate

# All env vars need to be set at build time
ARG WEBSOCKET_URL
ENV WEBSOCKET_URL=$WEBSOCKET_URL

ARG API_URL
ENV API_URL=$API_URL

# Clinical data storage: "server" (Postgres via /api/v1, needs the backend
# with STORAGE_MODE=postgres behind an authenticating proxy) or "local"
# (the browser's localStorage, for demos).
ARG DATA_STORAGE=server
ENV DATA_STORAGE=$DATA_STORAGE

FROM base AS build
COPY . /usr/src/app
WORKDIR /usr/src/app
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile \
  --filter web... \
  --filter shared-browser \
  --filter shared-config \
  --filter shared-services \
  --filter shared-utils
RUN pnpm --filter shared-utils build \
  && pnpm --filter shared-services build \
  && pnpm --filter shared-browser build
RUN pnpm deploy --filter=web /prod/web
WORKDIR /prod/web
RUN pnpm build

FROM node:24-slim AS web
COPY --from=build /prod/web/dist /usr/src/app
WORKDIR /usr/src/app
# run as non-root (node = uid 1000); bake `serve` so there's no runtime npx fetch / HOME write
RUN npm install -g serve && chown -R node:node /usr/src/app
USER node
EXPOSE 3000
CMD ["serve", "-s", "-l", "3000", "."]
