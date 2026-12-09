# Image unique pour l'application (next start) et le travailleur d'analyse (npm run worker).
# NON TESTÉE dans l'environnement de développement (pas de démon Docker disponible) : voir README, « Limites connues ».

# ---- Étape 1 : construction (dépendances complètes + next build) ----
FROM node:22-bookworm-slim AS construction
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
# Le postinstall exécute « prisma generate ».
RUN npm ci
COPY . .
RUN npm run build

# ---- Étape 2 : image finale (dépendances de production seulement) ----
FROM node:22-bookworm-slim AS final
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /app

# poppler-utils : extraction des photos des PDF (pdfimages). Polices : repli de Chromium pour le PDF exporté.
RUN apt-get update && apt-get install -y --no-install-recommends \
      openssl ca-certificates poppler-utils fonts-noto-core fonts-noto-color-emoji fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY prisma ./prisma
# Dépendances de production seulement (tsx et prisma en font partie : travailleur, migrations, seed, creer-compte).
RUN npm ci --omit=dev \
    && npx playwright-core install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/* /root/.npm \
    && chmod -R a+rX /ms-playwright

COPY --from=construction /app/.next ./.next
COPY --from=construction /app/public ./public
COPY next.config.ts tsconfig.json ./
COPY src ./src
COPY lib ./lib
COPY scripts ./scripts
# Réponses simulées de l'IA (IA_FAUSSE=1, démonstration).
COPY tests/fixtures/ia ./tests/fixtures/ia

# Dossier des fichiers déposés (STOCKAGE_DIR, monté en volume) et utilisateur sans privilèges.
RUN useradd --system --create-home --uid 10001 edl \
    && mkdir -p /donnees && chown edl:edl /donnees \
    && chown -R edl:edl /app/.next
USER edl
ENV STOCKAGE_DIR=/donnees \
    PORT=3000
VOLUME /donnees
EXPOSE 3000

# Application : migrations puis serveur (port PORT, 3000 par défaut). Binaires appelés directement (pas de npx/npm en PID 1) ;
# le compose ajoute « init: true » pour récupérer les processus orphelins de Chromium. Le service « worker » remplace cette commande.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node_modules/.bin/next start -p ${PORT:-3000}"]
