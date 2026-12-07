#!/usr/bin/env bash
# One command to run BVG Late Note on your own computer:
#
#   ./start.sh          web app + collector + PostgreSQL   -> http://localhost:8000
#   ./start.sh mqtt     the same, plus the MQTT pipeline (Mosquitto, sensor, subscriber)
#   ./start.sh stop     stop everything (the data stays in the "pgdata" volume)
#
# Needs only Docker (Docker Desktop, OrbStack or Docker Engine with Compose v2).
# On the first run it writes a .env file with random passwords. .env is
# git-ignored and readable only by you, so no secret ever lands in Git.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "Docker with Compose v2 is needed: https://docs.docker.com/get-docker/" >&2
  exit 1
fi

if [[ "${1:-}" == "stop" ]]; then
  docker compose --profile mqtt down
  exit 0
fi

if [[ ! -f .env ]]; then
  # finite input + cut, so `set -o pipefail` cannot kill the pipe with SIGPIPE
  gen() { head -c 600 /dev/urandom | LC_ALL=C tr -dc 'A-Za-z0-9' | cut -c1-28; }
  (umask 077; printf 'POSTGRES_PASSWORD=%s\nMQTT_PASSWORD=%s\n' "$(gen)" "$(gen)" > .env)
  echo "Created .env with random passwords (git-ignored, only readable by you)."
fi

if [[ "${1:-}" == "mqtt" ]]; then
  export COMPOSE_PROFILES=mqtt
fi

docker compose up --build -d

echo -n "Waiting for the web app"
for _ in $(seq 1 60); do
  if curl -fsS http://localhost:8000/healthz >/dev/null 2>&1; then
    echo
    echo "BVG Late Note is running: http://localhost:8000"
    echo "Health check:             http://localhost:8000/healthz"
    echo "The collector checks BVG every 2 minutes, so the first delays appear after a few minutes."
    echo "Logs: docker compose logs -f    Stop: ./start.sh stop"
    exit 0
  fi
  echo -n "."
  sleep 2
done
echo
echo "The web app did not answer on port 8000 within 2 minutes. See: docker compose logs web" >&2
exit 1
