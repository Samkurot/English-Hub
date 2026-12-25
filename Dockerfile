# De schoolserver van English Hub, klaar voor een hosting.
# Een hosting leest dit bestand en bouwt er zelf een draaiende server van.
# Uitleg in gewone taal staat in handleiding-schoolserver.html.

FROM node:26-slim

# Dit zijn vaste keuzes. Het adres en de startcode vul je zelf in bij de hosting, nooit hier.
ENV NODE_ENV=production \
    ENGLISH_HUB_CONTAINER=1 \
    ENGLISH_HUB_STAND=school \
    ENGLISH_HUB_PROXY=1 \
    ENGLISH_HUB_LUISTER=0.0.0.0 \
    ENGLISH_HUB_DATA=/data \
    PORT=3000

WORKDIR /app

# Eerst de inlogbibliotheek, precies in de versie van package-lock.json
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# Daarna de website en de server zelf
COPY . .

EXPOSE 3000
CMD ["node", "server/start.js"]
