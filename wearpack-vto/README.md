# Wearpack VTO Engine (Next.js Compatible)

Isi branch ini sudah dibersihkan dari wrapper Vite dan `@react-three/fiber` supaya **tidak bentrok** dengan Next.js (`Athrsyd/Profile-Sija`).
Semua file TypeScript di `wearpack-vto/engine/` hanya memakai `three`, `react`, dan `@mediapipe/tasks-vision` yang sudah ada di `package.json` repo utama.

## Struktur
- `public/wp/wearpack_core.wasm` — Binary WASM hasil kompilasi Rust (mesh 3D prosedural wearpack SMKN 26 + rig pose + Verlet cloth physics solver).
- `public/wp/smkn26-logo.jpg` — Logo resmi SMKN 26 Jakarta (background putih luar dihapus otomatis saat load atlas).
- `wearpack-vto/rust-core/` — Source code Rust (`Cargo.toml`, `src/lib.rs`) tanpa crate eksternal.
- `wearpack-vto/scripts/build-wasm.sh` — Script build ulang WASM.
- `wearpack-vto/engine/` — Modul TypeScript siap pakai untuk Next.js (Client Component):
  - `vto.ts` — Tipe data `UpperBodyPose`, `ClothSimParams`, `VtoPerfMetrics`.
  - `wearpackWasm.ts` — Zero-copy bridge `Float32Array`/`Uint32Array` ke `/wp/wearpack_core.wasm`.
  - `wearpackAtlas.ts` — Generator `CanvasTexture` Albedo & Bump (otomatis memuat `/wp/smkn26-logo.jpg`).
  - `usePoseTracker.ts` — Hook `'use client'` MediaPipe `PoseLandmarker` + pitch-stabilized pose & fallback estimasi pinggul.

## Catatan Integrasi ke Next.js
Gunakan `<canvas>` dengan `three` (`THREE.WebGLRenderer`, `THREE.Scene`, `THREE.BufferGeometry`) langsung di dalam Client Component (`'use client'`), lalu hubungkan `WearpackWasmBridge.load('/wp/wearpack_core.wasm')`, `createWearpackAtlas(2048)`, dan `usePoseTracker`.
Jangan lupa panggil `.dispose()` pada geometry, material, texture, dan renderer saat component unmount.
