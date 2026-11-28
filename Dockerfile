# The Lemmaboard image: the API server, which also serves the web app.
#
# Built in stages, so the final image only contains what is needed to run:
#   workspace  pnpm and the package lists (shared by the next two stages)
#   build      installs everything, builds the web app, collects the runtime files
#   prod-deps  installs only the server's runtime libraries
#   runtime    the small final image; runs as the non-root user "node"

# The Node base image, pinned to an exact checksum ("digest") so a changed or tampered image
# cannot slip in unnoticed. The digest is for the multi-platform index (x86 and ARM).
# How to update it: docs/updating-dependencies.md.
ARG NODE_IMAGE=node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5

FROM ${NODE_IMAGE} AS workspace
# Corepack is no longer part of Node 26, so pnpm is installed directly (same version as package.json).
RUN npm install --global pnpm@12.23.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/schema/package.json packages/schema/
COPY packages/ink-engine/package.json packages/ink-engine/

FROM workspace AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @lemmaboard/web build
# Collect exactly the files the server needs at runtime, without tests.
RUN mkdir -p /out/apps/server /out/apps/web /out/packages/schema \
 && cp -r apps/server/package.json apps/server/src apps/server/drizzle /out/apps/server/ \
 && cp -r apps/web/dist /out/apps/web/ \
 && cp -r packages/schema/package.json packages/schema/src /out/packages/schema/ \
 && rm -r /out/apps/server/src/testing \
 && find /out -name '*.test.ts' -delete

FROM workspace AS prod-deps
# Only the server and what it depends on (the schema package), without development tools.
RUN pnpm install --frozen-lockfile --prod --filter "@lemmaboard/server..."

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8100 \
    BACKUP_DIR=/backups \
    UPLOAD_DIR=/uploads
WORKDIR /app
# Files belong to root and are only readable by "node": the app cannot change its own code.
COPY package.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=prod-deps /app/packages/schema/node_modules ./packages/schema/node_modules
COPY --from=build /out ./
RUN mkdir -p /backups /uploads && chown node:node /backups /uploads

USER node
EXPOSE 8100
# Docker asks the server every 30 s whether it is healthy (database reachable).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8100)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/server/src/index.ts"]
