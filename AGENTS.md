<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Mitra Industri SIJA

- Gunakan `data/partners.json` untuk daftar dan profil mitra. Pertahankan `id` sebagai slug agar tautan lama tetap berfungsi. Simpan logo di `public/mitra/`.
- Tampilkan posisi PKL jika tersedia. Jaga kerahasiaan nama, nomor identitas, dan kontak siswa saat mengolah Excel.
- Periksa tiga baris logo di layar HP dan desktop saat animasi berjalan dan dijeda. Pastikan logo dan nama muat di setiap kartu.
- Buka profil dari kartu mitra. Baca `params` di dalam batas `Suspense` agar navigasi instan berfungsi.
