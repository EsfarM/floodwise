# Stage 1: Build React + Vite frontend
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# Stage 2: Build Express + TypeScript backend
FROM node:22-alpine AS server-builder
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install
COPY server/ ./
RUN npm run build

# Stage 3: Production runtime image for Cloud Run
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm install --omit=dev

COPY --from=server-builder /app/server/dist ./dist
COPY --from=server-builder /app/server/src/db/migrations ./dist/db/migrations
COPY --from=client-builder /app/client/dist /app/client/dist

USER node
EXPOSE 8080

CMD ["node", "dist/index.js"]
