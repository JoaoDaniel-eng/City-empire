# City Empire — backend Fase 3 (beta fechado)
# Build:  docker build -t city-empire .
# Run:    docker run -p 8322:8322 -v city-empire-data:/var/data \
#           -e ADMIN_EMAIL=voce@exemplo.com -e ADMIN_PASSWORD='<defina-uma-senha>' city-empire
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY server ./server
COPY tools ./tools
COPY docs ./docs
# Fase 7: PWA (manifest/service worker) e landing /sobre. Ícones são
# gerados no build (PNGs não vão no snapshot-push); capturas da landing
# vão embutidas em server/landing-shots.mjs.
COPY public ./public
RUN npm run assets && npm run build && mkdir -p /var/data
ENV PORT=8322 DB_PATH=/var/data/city-empire.db NODE_ENV=production
EXPOSE 8322
VOLUME ["/var/data"]
CMD ["node", "server/server.mjs"]
