FROM ghcr.io/cameraui/camera.ui@sha256:951d68be99f8786b7c00ba30fbf85be5cc7946bf36c4bcc7e7c7e79a51abd335 AS base

FROM base AS build
WORKDIR /src

COPY server/package*.json server/.npmrc ./server/
COPY ui/package*.json ui/.npmrc ./ui/
RUN --mount=type=secret,id=proxy_ca \
    if [ -r /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    npm ci --prefix server --no-audit --no-fund --maxsockets=4 \
    && npm ci --prefix ui --no-audit --no-fund --maxsockets=4

COPY server/ ./server/
COPY shared/ ./shared/
COPY ui/ ./ui/
ENV CAMERA_UI_PORT=3443 CAMERA_UI_UI_PORT=3100

RUN cd server && ./node_modules/.bin/tsc && npm run copy:files && node scripts/build-docs.mjs
RUN npm --prefix ui run build
RUN --mount=type=secret,id=proxy_ca \
    if [ -r /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    npm prune --prefix server --omit=dev --no-audit --no-fund

FROM base
COPY --from=build /src/server/dist/server/ /opt/camera-ui/server/
COPY --from=build /src/server/dist/interface/ /opt/camera-ui/interface/
COPY --from=build /src/server/node_modules/ /opt/camera-ui/server/node_modules/
COPY --chmod=755 docker/run-camera-ui /etc/s6-overlay/s6-rc.d/cameraui/run

ENV CAMERA_UI_RUNMODE=docker
