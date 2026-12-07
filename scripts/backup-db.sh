#!/usr/bin/env bash
# Back up the database to backups/latenote-<UTC time>.dump (PostgreSQL custom format).
#
#   scripts/backup-db.sh           the local Docker Compose database
#   scripts/backup-db.sh --azure   the Azure PostgreSQL server (an extra copy next to
#                                  Azure's own automatic backups; needs `az login` and
#                                  the admin-IP firewall rule from infra/02)
#
# Keeps the newest 14 dumps and deletes older ones. backups/ is git-ignored.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
OUT="backups/latenote-$(date -u +%Y%m%dT%H%M%SZ).dump"

if [[ "${1:-}" == "--azure" ]]; then
  source infra/config.sh
  # The connection string is read from Key Vault and only kept in this process.
  URL="$(az keyvault secret show --vault-name "$KV" -n database-url --query value -o tsv)"
  docker run --rm -e URL="$URL" postgres:16-alpine sh -c 'pg_dump --format=custom "$URL"' > "$OUT"
  unset URL
else
  docker compose exec -T db pg_dump -U latenote -d latenote --format=custom > "$OUT"
fi

# Refuse to keep an empty or broken dump.
if [[ ! -s "$OUT" ]]; then rm -f "$OUT"; echo "Backup failed: empty dump" >&2; exit 1; fi
echo "Backup written: $OUT ($(du -h "$OUT" | cut -f1))"

# Keep the newest 14.
ls -1t backups/latenote-*.dump | tail -n +15 | while read -r old; do rm -f "$old"; done
