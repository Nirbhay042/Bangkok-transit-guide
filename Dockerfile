FROM node:24-bookworm-slim AS build

WORKDIR /workspace
RUN npm install --global pnpm@10.34.7

COPY . .
RUN pnpm install --frozen-lockfile

ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_GOOGLE_MAPS_API_KEY
ARG VITE_MAPBOX_ACCESS_TOKEN

RUN test -n "$VITE_FIREBASE_API_KEY" \
  && test -n "$VITE_FIREBASE_AUTH_DOMAIN" \
  && test -n "$VITE_FIREBASE_PROJECT_ID" \
  && test -n "$VITE_FIREBASE_APP_ID"

ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
  VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
  VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID \
  VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID \
  VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY \
  VITE_MAPBOX_ACCESS_TOKEN=$VITE_MAPBOX_ACCESS_TOKEN

RUN pnpm --filter @workspace/api-server run build
RUN PORT=5000 BASE_PATH=/ pnpm --filter @workspace/bangkok-travel-guide run build
RUN pnpm --filter @workspace/api-server deploy --prod --legacy /deploy/api
RUN cp -a artifacts/api-server/dist /deploy/api/dist
RUN cp -a artifacts/bangkok-travel-guide/dist/public /deploy/api/public

FROM node:24-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production \
  APP_ENV=production \
  PORT=8080 \
  WEB_ASSET_DIR=/app/public

COPY --from=build /deploy/api/ ./

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--enable-source-maps", "dist/index.mjs"]
