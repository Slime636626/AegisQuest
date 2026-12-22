FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL

COPY package.json package-lock.json ./
COPY packages/shared-core/package.json ./packages/shared-core/
COPY apps/parent-app/package.json ./apps/parent-app/

RUN npm ci --workspace=@aegisquest/shared-core --workspace=@aegisquest/parent-app --include-workspace-root

COPY packages/shared-core ./packages/shared-core
COPY apps/parent-app ./apps/parent-app

RUN npm run build --workspace=@aegisquest/shared-core --workspace=@aegisquest/parent-app

FROM nginx:1.27-alpine
COPY --from=builder /app/apps/parent-app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
