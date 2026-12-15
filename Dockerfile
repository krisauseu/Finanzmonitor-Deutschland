# syntax=docker/dockerfile:1
FROM python:3.14-slim-bookworm@sha256:b295aff0442bf828c71e01c8e6f4eab2076635fd84acc31099132efda6baffb7 AS importer
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 FINMON_DB=/data/monitor.sqlite
COPY importer/requirements.txt ./
RUN pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: -r requirements.txt \
    && install -d -o 10001 -g 10001 -m 0750 /data
COPY importer ./importer
USER 10001:10001
ENTRYPOINT ["python","-m","importer"]
CMD ["--loop"]

FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS node
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
FROM node AS build
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit --ignore-scripts
COPY next.config.ts tsconfig.json ./
COPY app ./app
COPY components ./components
COPY lib ./lib
RUN npm run build

FROM node AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 FINMON_DB=/data/monitor.sqlite
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
RUN install -d -o 10001 -g 10001 -m 0750 /data
USER 10001:10001
EXPOSE 3000
CMD ["node","server.js"]
