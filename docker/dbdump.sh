#!/bin/sh
# Runs once before Lemmaboard starts (service lemmaboard-dbdump in compose.yaml):
# dumps the database to /backups, so every update has a copy from just before it.
# Keeps the newest $KEEP dumps. Writes to a temporary name first, so a half-written
# dump never looks complete.
# pipefail: if pg_dump fails, the whole `pg_dump | gzip` line fails (not only when gzip does).
set -eu -o pipefail

KEEP="${KEEP:-14}"
if ! touch /backups/.write-test 2>/dev/null; then
  echo "ERROR: the backup folder is missing or not writable for user $(id -u)."
  echo "Create it on the host and give it to that user, e.g.: mkdir -p backups && sudo chown $(id -u):$(id -g) backups"
  exit 1
fi
rm -f /backups/.write-test

name="lemmaboard-db-$(date +%Y-%m-%d_%H%M%S).sql.gz"
trap 'rm -f "/backups/.$name.partial"' EXIT
pg_dump --no-owner | gzip > "/backups/.$name.partial"
mv "/backups/.$name.partial" "/backups/$name"
echo "Database dump written: $name"

# Delete older dumps beyond the newest $KEEP (names sort by date).
ls -1 /backups/lemmaboard-db-*.sql.gz | sort -r | tail -n "+$((KEEP + 1))" | while read -r old; do
  rm -f "$old"
  echo "Deleted old dump: $(basename "$old")"
done
