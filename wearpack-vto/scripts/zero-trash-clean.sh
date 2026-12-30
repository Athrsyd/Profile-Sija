#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "=== ZERO-TRASH CLEANUP (Termux Storage Guard) ==="
df -h /data/data/com.termux/files/home

# 1. Bersihkan artefak build Rust (cargo target bisa membengkak ratusan MB)
if [ -d "$ROOT_DIR/rust-core/target" ]; then
  echo "[1/5] Membersihkan cargo target..."
  (cd "$ROOT_DIR/rust-core" && cargo clean)
fi

# 2. Bersihkan cache Vite & build output temporary jika diminta (--all)
echo "[2/5] Membersihkan cache Vite & temporary files..."
rm -rf "$ROOT_DIR/node_modules/.vite" "$ROOT_DIR/.vite" "$ROOT_DIR/tsconfig.tsbuildinfo"
if [[ "${1:-}" == "--all" ]]; then
  rm -rf "$ROOT_DIR/dist"
fi

# 3. Bersihkan npm & yarn/pnpm cache + ~/.cargo registry/git cache
echo "[3/5] Membersihkan npm cache & cargo caches..."
npm cache clean --force >/dev/null 2>&1 || true
rm -rf "${HOME}/.npm/_cacache" "${HOME}/.npm/_logs" \
       "${HOME}/.cargo/registry/cache" "${HOME}/.cargo/registry/src" \
       "${HOME}/.cargo/git/db"

# 4. Bersihkan apt/pkg cache Termux jika ada sisa .deb
echo "[4/5] Membersihkan apt cache Termux..."
if command -v apt-get >/dev/null 2>&1; then
  apt-get clean >/dev/null 2>&1 || true
fi
rm -rf /data/data/com.termux/files/usr/var/cache/apt/archives/*.deb 2>/dev/null || true

# 5. Audit ukuran node_modules & file proyek
echo "[5/5] Audit ukuran direktori:"
du -sh "$ROOT_DIR/public/wasm" "$ROOT_DIR/src" "$ROOT_DIR/rust-core" 2>/dev/null || true
if [ -d "$ROOT_DIR/node_modules" ]; then
  du -sh "$ROOT_DIR/node_modules"
  echo "Top 8 paket terbesar di node_modules:"
  du -sh "$ROOT_DIR/node_modules"/* 2>/dev/null | sort -hr | head -n 8
fi

echo "=== Storage Tersedia Setelah Pembersihan ==="
df -h /data/data/com.termux/files/home
