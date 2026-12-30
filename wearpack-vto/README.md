# Coba Wearpack SIJA

Buka `/program/jurusan/sija/wearpack` untuk AR atau tambahkan `#studio` untuk langsung melihat seragam 360° tanpa kamera. Akses kamera memerlukan HTTPS atau localhost. Pengembangan web biasa memakai GLB dan WASM yang sudah ada di `public/wp/`.

## Membuat ulang aset

Dari root repo dengan paket npm terpasang, Rust stabil, dan hasil ekspor Blender di `blender/SMKN26/Wearpack-SMKN26-V4.glb`, jalankan

```sh
rustup target add wasm32-unknown-unknown
node wearpack-vto/build.mjs
```

Skrip mengompilasi `rust-core`, menghitung bayangan lokal pada warna vertex dan mengganti seluruh data gambar nametag di GLB. Hasil web memakai `public/wp/wearpack_core.wasm` dan `public/wp/wearpack-v4.glb`. File Blender sumber tetap utuh. Jika hanya Rust yang berubah, jalankan `node wearpack-vto/build.mjs --rust-only` untuk memakai GLB yang sudah ada. Sertakan `wearpack-vto/assetHashes.json` yang diperbarui bersama hasil build agar browser mengenali aset baru.

## Cara kerja

- `components/sija/wearpack/` memuat model V4 untuk kedua mode. Modul AR mengisi posisi dan normal awal satu kali. Rust menerima enam titik bahu, siku, dan pinggul dalam koordinat tinggi layar, dengan sumbu Y ke atas dan Z ke kamera. Skala mesh dan bobot bahu dikalibrasi untuk ekspor V4 dalam meter.
- Rust membentuk kurva dari bahu ke pinggul, memutar kain mengikuti arah kurva dan memberi lipatan pada sisi yang tertekan saat badan menekuk. WebGL membaca posisi dan normal langsung dari memori WASM. Jangan memperbesar memori setelah buffer diikat ke Three.js.
- Browser menyimpan GLB, WASM, runtime MediaPipe dan kedua model di IndexedDB `sija-wearpack` selama penyimpanan tersedia. Setiap aset diperiksa dengan SHA-256. Saat berpindah kamera, aplikasi hanya mengganti stream dan menghapus pose lama. Frame kamera tidak diunggah atau disimpan di IndexedDB.
- [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) dan [Selfie Multiclass](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) berjalan di worker terpisah dengan maksimal satu frame aktif per model. Shader menggeser mask kulit mengikuti siku dan pergelangan tangan. Jika bentuk lengan sudah berubah terlalu jauh, shader beralih ke perkiraan dari pose terbaru.
- Jika segmentasi gagal atau browser perlu menjalankan pelacakan di thread utama, bagian leher dan lengan ditaksir dari titik tubuh. Kamera paling cocok untuk satu orang menghadap depan. Kain asli yang longgar, lengan panjang, gerakan cepat, dan pose menyamping dapat menyebabkan tepi baju asli tampak. Pilihan S–XL mengubah skala visual dan tidak mengukur ukuran badan.

## Nametag

Aset `assets/your-name.png` dibuat dengan ImageGen dalam mode edit berdasarkan referensi nametag seragam, lalu dipotong dan dikemas sebagai tekstur 512 × 104. Prompt yang digunakan

> Replace the name with exactly "YOUR NAME" on this Indonesian school uniform name patch. Keep the Indonesian flag, red above white, on the left and a dark green fabric field with bold black embroidered uppercase lettering on the right. Match the reference slim black stitched border and aspect ratio 5:1. Flat, straight, front-facing, evenly lit, crisp high-resolution texture for a 3D garment. Patch fills the width of a wide white canvas, with minimal white padding. No shadows or additional writing.
