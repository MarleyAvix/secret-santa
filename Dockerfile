# --- Étape 1 : installation et build -------------------------------------
FROM node:24-bookworm-slim AS build
WORKDIR /app

# Outils de compilation pour better-sqlite3 si aucun binaire précompilé
# ne correspond à la plateforme.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json tsconfig.client.json tsconfig.server.json vite.config.ts index.html ./
COPY src ./src
RUN npm run build \
  && npm prune --omit=dev --no-audit --no-fund

# --- Étape 2 : runtime -----------------------------------------------------
FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./

# La base SQLite vit dans /app/data : monter un volume persistant dessus.
RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV PORT=3000
ENV DATABASE_PATH=/app/data/secret-santa.db
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "dist/server/index.js"]
