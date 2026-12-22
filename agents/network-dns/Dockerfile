FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared-core/package.json packages/shared-core/tsconfig.json ./packages/shared-core/
COPY agents/network-dns/package.json agents/network-dns/tsconfig.json ./agents/network-dns/

RUN npm ci --workspace=@aegisquest/shared-core --workspace=@aegisquest/network-dns

COPY packages/shared-core/src ./packages/shared-core/src
COPY agents/network-dns/src ./agents/network-dns/src

RUN npm run build --workspace=@aegisquest/shared-core && npm run build --workspace=@aegisquest/network-dns

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV DNS_HOST=0.0.0.0
ENV DNS_PORT=53

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-core/package.json ./packages/shared-core/package.json
COPY --from=builder /app/packages/shared-core/dist ./packages/shared-core/dist
COPY --from=builder /app/agents/network-dns/package.json ./agents/network-dns/package.json
COPY --from=builder /app/agents/network-dns/dist ./agents/network-dns/dist

EXPOSE 53/udp 53/tcp

CMD ["node", "agents/network-dns/dist/main.js"]
