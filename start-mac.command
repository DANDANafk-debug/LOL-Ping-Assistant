#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[lolping] Node.js not found. Please install Node.js 22.12+ first."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[lolping] Installing npm dependencies..."
  npm install
fi

if [ ! -x "native/hook-helper/build/hook-helper" ]; then
  echo "[lolping] Building native input helper..."
  npm run build:helper
fi

if [ ! -f "out/main/index.js" ]; then
  echo "[lolping] Building app..."
  npm run build
fi

echo "[lolping] Starting lolping..."
echo "[lolping] First run on macOS: grant Accessibility permission in System Settings -> Privacy & Security -> Accessibility."
npm run start
