# syntax=docker/dockerfile:1

# Node runs the TypeScript sources directly (type stripping), so there is no build stage;
# a separate stage only installs production dependencies.
FROM node:26-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:26-alpine
ENV NODE_ENV=production \
    PORT=10000
WORKDIR /app
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node migrations ./migrations
COPY --chown=node:node src ./src
USER node
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --quiet --output-document=- "http://127.0.0.1:${PORT}/healthz" > /dev/null || exit 1
CMD ["node", "src/server.ts"]
