# The production image. docs/wiki/Production-Image.md says how to run it.
#
# The exact release and its digest, so every build starts from the same bytes.
FROM node:24.21.0-trixie-slim@sha256:173f125896c3b47ddf056734c7ea789d04595a6a08769a8f78e0df642781fb66 AS base
WORKDIR /app

FROM base AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY . .
# Without a network, so a build that starts to download something fails here.
RUN --network=none NEXT_OUTPUT=standalone pnpm build

FROM base
# Docker sets HOSTNAME to the container's own name, which is where Next would listen.
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
# Owned by root, so the server cannot change its own code.
COPY LICENSE ./
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/src/server/request-log.ts /app/src/server/start-request-log.ts ./src/server/
# The two folders it writes to: uploaded files, and the pictures Next resizes.
RUN install -d -o node -g node storage .next/cache
# The image's `node` user, by number so that Kubernetes can tell it is not root.
USER 1000:1000
EXPOSE 3000
# The request log is loaded before the server, so it has a line for a request
# that arrives while the server is starting.
CMD ["node", "--import", "./src/server/start-request-log.ts", "server.js"]
