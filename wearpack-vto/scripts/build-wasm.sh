#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUST_DIR="$ROOT_DIR/rust-core"
OUT_DIR="$ROOT_DIR/public/wasm"
WASM_BIN="$RUST_DIR/target/wasm32-unknown-unknown/release/wearpack_core.wasm"

echo "[1/4] Menjalankan unit test topologi & fisika kain (Rust)..."
cd "$RUST_DIR"
cargo test

echo "[2/4] Mengompilasi Rust ke wasm32-unknown-unknown (release opt-level=3 + LTO)..."
cargo build --target wasm32-unknown-unknown --release

mkdir -p "$OUT_DIR"
cp "$WASM_BIN" "$OUT_DIR/wearpack_core.wasm"

if command -v llvm-strip >/dev/null 2>&1; then
  echo "[3/4] Strip simbol debug dengan llvm-strip..."
  llvm-strip --strip-all "$OUT_DIR/wearpack_core.wasm" || true
fi

SIZE_BYTES=$(wc -c < "$OUT_DIR/wearpack_core.wasm")
echo "[4/4] Selesai! Ukuran binary WASM: ${SIZE_BYTES} bytes ($OUT_DIR/wearpack_core.wasm)"

if [[ "${1:-}" == "--zero-trash" ]]; then
  echo "[Zero-Trash] Membersihkan rust-core/target setelah kompilasi..."
  cargo clean
fi
