#!/data/data/com.termux/files/usr/bin/bash
set -e
echo "=== ZAV LIVE DUNGEON Universal Updater ==="
if [ -d ".git" ]; then
  echo "[1/3] Menarik update terbaru dari GitHub..."
  git pull origin main || echo "Lewati git pull (offline/lokal)."
fi
if [ ! -d "node_modules" ]; then
  echo "[2/3] Menginstall dependencies..."
  npm install --omit=dev --no-audit --no-fund
else
  echo "[2/3] Dependencies sudah siap."
fi
VER=$(node -e "try{console.log(require('./VERSION.json').version)}catch(e){console.log('V1.0.0.0')}")
echo "[3/3] Selesai! Versi aktif: $VER"
echo "Jalankan: npm start (http://localhost:8787)"
