# The production image. docs/wiki/Production-Image.md says how to run it.
#
# The exact release and its digest, so every build starts from the same bytes.
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS base
WORKDIR /app

FROM base AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY . .
# Without a network, so a build that starts to download something fails here.
RUN --network=none NEXT_OUTPUT=standalone pnpm build
# What runs beside the server, each in one file with the packages it needs.
RUN --network=none pnpm exec esbuild src/db/migrate.ts src/db/check-at-start.ts \
  --bundle --platform=node --format=esm --outdir=commands --banner:js='#!/usr/bin/env node'

FROM base
# Docker sets HOSTNAME to the container's own name, which is where Next would listen.
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
# Owned by root, so the server cannot change its own code.
COPY LICENSE ./
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/.next/worker.cjs ./.next/worker.cjs
COPY --from=build /app/src/server/request-log.ts /app/src/server/start-request-log.ts ./src/server/
COPY --from=build /app/src/lib/routes.ts ./src/lib/
COPY --from=build /app/commands ./commands
COPY --from=build /app/src/db/migrations/*.sql ./src/db/migrations/
COPY --from=build /app/src/db/migrations/meta/_journal.json ./src/db/migrations/meta/
# So that `docker run … migrate` finds it.
RUN chmod +x commands/migrate.js && ln -s /app/commands/migrate.js /usr/local/bin/migrate
# Runs jobs and no web server, once the same check as the server's has passed.
RUN printf '#!/bin/sh\n: > /tmp/olive-worker\nexec node --import /app/commands/check-at-start.js /app/.next/worker.cjs\n' \
  > /usr/local/bin/worker && chmod +x /usr/local/bin/worker
# The one folder it writes to, for uploaded files.
RUN install -d -o node -g node storage
# The image's `node` user, by number so that Kubernetes can tell it is not root.
USER 1000:1000
EXPOSE 3000
# Liveness and not readiness: replacing a container cannot bring a database back,
# and this image does not start without one. A worker serves nothing to ask, so
# its command leaves a file saying so. The slim base has no curl.
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "require('node:fs').existsSync('/tmp/olive-worker') || fetch(`http://127.0.0.1:${process.env.PORT}/api/health/live`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Both are loaded before the server. The request log has a line for a request
# that arrives while the server is starting, and the check ends the process if the
# database does not have the migrations this image has.
CMD ["node", "--import", "./src/server/start-request-log.ts", "--import", "./commands/check-at-start.js", "server.js"]
