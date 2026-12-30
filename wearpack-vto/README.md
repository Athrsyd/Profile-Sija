# Coba Wearpack SIJA

Buka `/program/jurusan/sija/wearpack` untuk AR atau tambahkan `#studio` untuk langsung melihat seragam 360° tanpa kamera. Akses kamera memerlukan HTTPS atau localhost. Pengembangan web biasa memakai GLB dan WASM yang sudah ada di `public/wp/`.

## Membuat ulang aset

Dari root repo dengan paket npm terpasang, Rust stabil, dan hasil ekspor Blender di `blender/SMKN26/Wearpack-SMKN26-V4.glb`, jalankan

```sh
rustup target add wasm32-unknown-unknown
node wearpack-vto/build.mjs
```

Skrip mengompilasi `rust-core`, menghitung bayangan lokal pada warna vertex dan mengganti seluruh data gambar nametag di GLB. Hasil web memakai `public/wp/wearpack_core.wasm` dan `public/wp/wearpack-v4.glb`. File Blender sumber tetap utuh. Jika hanya Rust yang berubah, kompilasi ulang dengan Cargo dari `rust-core` dan salin `target/wasm32-unknown-unknown/release/wearpack_core.wasm` ke `public/wp/`.

## Cara kerja

- `components/sija/wearpack/` memuat model V4 untuk kedua mode. Modul AR mengisi posisi dan normal awal satu kali. Rust menerima enam titik bahu, siku, dan pinggul dalam koordinat tinggi layar, dengan sumbu Y ke atas dan Z ke kamera. Skala mesh dan bobot bahu dikalibrasi untuk ekspor V4 dalam meter.
- Setiap pembaruan Rust memakai filter posisi yang peka terhadap kecepatan, orientasi bahu dan pinggang terpisah, gerakan lengan serta pegas teredam pada kelim. WebGL membaca posisi dan normal langsung dari memori WASM. Jangan memperbesar memori setelah buffer diikat ke Three.js.
- [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) dan [Selfie Multiclass](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) berjalan di browser. Browser mengunduh runtime MediaPipe dan model AI saat membuka AR. Kode ini tidak mengunggah frame kamera. Satu frame diproses pada satu waktu. Shader menyisakan rambut, wajah, leher, dan lengan bawah di depan kain sesuai perkiraan kedalaman.
- Jika segmentasi gagal atau browser perlu menjalankan pelacakan di thread utama, bagian leher dan lengan ditaksir dari titik tubuh. Kamera paling cocok untuk satu orang menghadap depan. Kain asli yang longgar, lengan panjang, gerakan cepat, dan pose menyamping dapat menyebabkan tepi baju asli tampak. Pilihan S–XL mengubah skala visual dan tidak mengukur ukuran badan.

## Nametag

Aset `assets/your-name.png` dibuat dengan ImageGen dalam mode edit berdasarkan referensi nametag seragam, lalu dipotong dan dikemas sebagai tekstur 512 × 104. Prompt yang digunakan

> Replace the name with exactly "YOUR NAME" on this Indonesian school uniform name patch. Keep the Indonesian flag, red above white, on the left and a dark green fabric field with bold black embroidered uppercase lettering on the right. Match the reference slim black stitched border and aspect ratio 5:1. Flat, straight, front-facing, evenly lit, crisp high-resolution texture for a 3D garment. Patch fills the width of a wide white canvas, with minimal white padding. No shadows or additional writing.
