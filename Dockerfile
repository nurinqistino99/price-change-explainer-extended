# Production image (PR-1). Node.js 24 LTS. Build: docker compose build   Start: docker compose up -d
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production \
    PORT=3000 \
    NITRO_HOST=0.0.0.0 \
    DB_PATH=/data/pcx.sqlite \
    LEGACY_EXPORTS=/legacy/exports \
    LEGACY_COMPANY=/legacy/company_files
WORKDIR /app
COPY --from=build /app/.output ./.output
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/package.json ./package.json
RUN mkdir -p /data /legacy && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
STOPSIGNAL SIGTERM
CMD ["node", ".output/server/index.mjs"]
