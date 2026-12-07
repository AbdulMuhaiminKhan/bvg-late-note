#!/usr/bin/env bash
# Restore a dump made by scripts/backup-db.sh into the LOCAL Docker Compose database.
#
#   scripts/restore-db.sh backups/latenote-20261207T040000Z.dump
#
# It replaces the current tables with the ones in the dump. For the Azure
# database use point-in-time restore instead (see the hand-in backup notes).
set -euo pipefail
cd "$(dirname "$0")/.."
DUMP="${1:?usage: scripts/restore-db.sh backups/<file>.dump}"
[[ -s "$DUMP" ]] || { echo "No such dump: $DUMP" >&2; exit 1; }

start=$(date +%s)
docker compose exec -T db pg_restore -U latenote -d latenote --clean --if-exists --no-owner < "$DUMP"
docker compose restart web collector >/dev/null
echo "Restored $DUMP in $(( $(date +%s) - start )) s."
