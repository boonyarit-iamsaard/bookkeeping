# syntax=docker/dockerfile:1
# Built from the repository root: docker build -f apps/backup/Dockerfile .
# pg_dump must be at least the server's major version, so the tag tracks the
# production PostgreSQL major.
FROM postgres:18-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5
RUN apk add --no-cache age aws-cli bash
WORKDIR /opt/backup
COPY apps/backup/backup.sh apps/backup/common.sh apps/backup/manifest.sql ./
USER postgres
ENTRYPOINT ["/opt/backup/backup.sh"]
CMD []
