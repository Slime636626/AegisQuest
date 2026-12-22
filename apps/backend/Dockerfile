FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared-core/package.json packages/shared-core/
COPY apps/backend/package.json apps/backend/

RUN npm ci --workspace=@aegisquest/shared-core --workspace=@aegisquest/backend --include-workspace-root

COPY packages/shared-core packages/shared-core
COPY apps/backend apps/backend

RUN npm run build --workspace=@aegisquest/shared-core \
 && npm run build --workspace=@aegisquest/backend

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV AEGIS_DATA_FILE=/app/data/aegis-store.json
ENV AEGIS_STORAGE_DIR=/app/data/blobs

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared-core/package.json ./packages/shared-core/
COPY --from=build /app/packages/shared-core/dist ./packages/shared-core/dist
COPY --from=build /app/apps/backend/package.json ./apps/backend/
COPY --from=build /app/apps/backend/dist ./apps/backend/dist

RUN mkdir -p /app/data/blobs && chown -R node:node /app/data
USER node

EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/backend/dist/main.js"]
