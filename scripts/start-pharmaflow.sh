#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20 or newer is required. Install it, then run this file again."
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is required. Run: npm install -g pnpm"
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example. Review printer settings before first use."
fi

pnpm install --frozen-lockfile
pnpm build
mkdir -p logs
NODE_ENV=production pnpm start > logs/pharmaflow.log 2>&1 &
SERVER_PID=$!
sleep 2

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open http://127.0.0.1:3001 >/dev/null 2>&1 || true
fi

echo "PharmaFlow is running locally at http://127.0.0.1:3001 (PID $SERVER_PID)."
echo "To stop the server later, run: kill $SERVER_PID"
