# syntax=docker/dockerfile:1
# Novogent on Hermes's official image. Hermes keeps its own layout (the code in /opt/hermes, the
# /opt/data volume as its home, the s6 supervisor that runs the gateway); Novogent's database,
# secret and the company's working folder live in the same volume, so one volume holds the company.
# The -desktop tag carries the Bot's own screen; the plain tag (:v1.1.0) is about 1 GB smaller.
ARG HERMES_IMAGE=nousresearch/hermes-agent:v1.1.0-desktop

FROM node:24-trixie-slim AS build
WORKDIR /src
ENV CI=1 HUSKY=0
COPY package.json ./
RUN npm install --global --no-audit --no-fund \
    "pnpm@$(node -p 'require("./package.json").packageManager.split("@")[1]')"
COPY . .
# Only what the package is built from: the server, the web app and the command, with the root
# for its postinstall (varlock writes each app's env module there).
RUN pnpm install --frozen-lockfile \
    --filter novogent --filter "server..." --filter "web..." --filter "@novogent/cli..."
RUN pnpm novogent:pack && mv apps/cli/dist/novogent-*.tgz /novogent.tgz

FROM ${HERMES_IMAGE}
USER root
# LibreOffice without its windows draws slides and PDF files; the fonts have the widths of the ones
# most documents name, so their lines break where the author saw them break.
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      libreoffice-impress-nogui libreoffice-writer-nogui \
      fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea && \
    rm -rf /var/lib/apt/lists/*
COPY --from=build /novogent.tgz /tmp/novogent.tgz
# npm ci brings exactly the packages the package's shrinkwrap pins, for this image's platform, and
# runs none of their scripts.
RUN mkdir -p /opt/novogent/node_modules/novogent && \
    tar -xzf /tmp/novogent.tgz -C /opt/novogent/node_modules/novogent \
      --strip-components=1 --no-same-owner && \
    npm ci --prefix /opt/novogent/node_modules/novogent --omit=dev --ignore-scripts \
      --no-audit --no-fund && \
    ln -s /opt/novogent/node_modules/novogent/bin/novogent.mjs /usr/local/bin/novogent && \
    rm /tmp/novogent.tgz && npm cache clean --force
# On a stop, Hermes's supervisor signals the server first and waits for it. Without this it stops
# everything else first and then gives the server three seconds.
ENV S6_CMD_RECEIVE_SIGNALS=1
# Not /opt/data/novogent: that folder is the company's, shared with the Bots through the plugin.
ENV NOVOGENT_HOME=/opt/data/.novogent \
    NOVOGENT_WORKSPACE=/opt/data/workspace \
    HOST=0.0.0.0 \
    PORT=5831
EXPOSE 5831
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:5831/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Hermes's entrypoint runs this as its unprivileged user, after its own start-up scripts.
CMD ["novogent", "serve"]
