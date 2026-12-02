# Opening landing page SIJA

Buka halaman dengan pemandangan jalan menuju sekolah. Saat langit dan jalan sudah terlihat, gedung sekolah masuk dari kiri, disusul gedung biru dari kanan. Keduanya berhenti mengapit jalan yang mengarah ke cahaya di horizon. Gunakan `hasil_akhir.webp` sebagai patokan komposisi sebelum judul dan tombol hero muncul.

## Aset dan posisi akhir

Gunakan satu kanvas dengan rasio 2:1. Semua persentase di bawah mengacu pada kanvas. Pertahankan proporsi asli tiap gambar dan gunakan nama file persis seperti di tabel.

| File | Peran | Patokan visual |
| --- | --- | --- |
| `backround.webp` | Latar diam sepanjang opening | Penuhi kanvas. Gedung kecil dekat horizon, jalan, langit, dan bukit sudah menyatu dalam gambar. |
| `building_left.webp` | Fasad sekolah berkolom jingga | Potong sisi luar di tepi kiri dan atas kanvas. Ujung sayap kanan mencapai sekitar 51% lebar kanvas. Dasar kolom tengah berada sekitar 69% tinggi kanvas. |
| `building_rigth.webp` | Gedung biru di sisi kanan | Tepi gedung yang paling kiri mulai sekitar 76% lebar kanvas. Bagian tertinggi terpotong di kanan atas. Kaki menara terdekat mencapai sekitar 95% tinggi kanvas. |
| `hasil_akhir.webp` | Frame akhir dan ilustrasi statis hero | Gunakan sebagai lapisan teratas saat gerakan selesai agar posisi semak, kilau, dan pesawat kertas sesuai referensi. |

## Urutan animasi

| Waktu usulan | Tampilan |
| --- | --- |
| 0–150 ms | Tampilkan latar dan pertahankan kamera diam. Area tengah terbuka sehingga arah jalan langsung terlihat. |
| 150–1050 ms | Geser fasad sekolah dari luar sisi kiri ke posisi akhirnya. Mulai dengan gerak cepat, lalu perlambat menjelang berhenti. |
| 300–1200 ms | Geser gedung biru dari luar sisi kanan dengan kurva perlambatan yang sama. Jeda 150 ms membuat gerakan kedua gedung terbaca terpisah. |
| 1200–1400 ms | Naikkan opacity gambar akhir dari 0 ke 1 di atas ketiga lapisan. Samakan ukuran dan titik potongnya agar garis atap tidak tampak ganda. |
| 1400–1650 ms | Pertahankan ilustrasi akhir, lalu munculkan judul dan CTA hero. Lepas lapisan animasi setelah gambar akhir tampil penuh. |

## Catatan implementasi

- Tempatkan posisi akhir setiap gedung lewat CSS pada pembungkusnya. Animasikan gambar di dalam pembungkus dengan `translateX` hingga nol. Gunakan `cubic-bezier(0.22, 1, 0.36, 1)` agar gedung berhenti tanpa memantul.
- Semak hijau di kiri depan seharusnya menutupi kaki gedung selama gerakan. Buat salinan latar di atas gedung dan beri masker mengikuti siluet semak. Ratakan masker semak ke koordinat kanvas yang sama dengan latar asli.
- Di layar potret, tampilkan ilustrasi 2:1 selebar hero dan susun judul serta CTA di bawahnya. Dengan begitu kedua gedung tetap terlihat. Di desktop, pertahankan crop yang sama untuk semua lapisan, termasuk gambar akhir.
- Jadikan hero statis sebagai tampilan awal yang tetap berfungsi tanpa JavaScript. Mulai opening hanya ketika semua gambar sudah siap ditampilkan. Jika pemuatan lambat atau gagal, langsung gunakan hero yang tersedia. Untuk pengguna dengan `prefers-reduced-motion: reduce`, tampilkan komposisi akhir dan konten sejak awal.

## Cek sebelum rilis

Jeda animasi tepat sebelum gambar akhir muncul. Bandingkan posisi papan nama di antara kolom jingga, kaki menara kanan, dan ujung jalan dengan referensi. Saat transisi dilanjutkan, ketiganya harus tampak diam. Uji juga pada layar ponsel untuk memastikan kedua gedung terlihat dan CTA bisa digunakan.
