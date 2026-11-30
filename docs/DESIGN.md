# Design System & UI Specification — Profil SIJA SMKN 26 Jakarta

> **Single Source of Truth** untuk desain Figma dan implementasi frontend (React + Tailwind CSS + GSAP).  
> Referensi visual utama: `smkn26jkt.vercel.app/program/jurusan/sija`

---

## 1. Project Context & Architectural Constraints

- **Tujuan:** Halaman profil resmi Program Keahlian **Sistem Informasi, Jaringan, dan Aplikasi (SIJA)** SMKN 26 Jakarta (Program 4 Tahun).
- **Mode Deployment (`<iframe>` Embedded):**
  - Halaman ini di-embed ke dalam web utama sekolah (`smkn26jkt.sch.id`).
  - **WAJIB DIHINDARI:** Jangan membuat *Top Navbar*, *Global Footer*, atau *Floating Chatbot Button* (sudah ditangani oleh web utama sekolah).
  - **Link Eksternal:** Semua tautan keluar (Instagram, GitHub, Google Drive, demo proyek) wajib menggunakan `target="_blank" rel="noopener noreferrer"`.
  - **Viewport & Scroll:** Hindari penggunaan `h-screen` (`100vh`) kaku pada section agar tidak memicu *double scrollbar* di dalam iframe. Gunakan padding vertikal natural dan dukungan `ResizeObserver` (`postMessage`) bila diperlukan.

---

## 2. Aesthetic Direction

- **Gaya Utama:** **Bold Pop-Tech & Soft Neo-Brutalism**.
- **Karakter Visual:** Energik, tegas, modern, dan *tactile*—mengambil identitas warna seragam *wearpack* SIJA (Oranye Terang & Biru Dongker).
- **Strict Anti-Patterns (Dilarang):**
  - ❌ Tidak ada gradien (*linear/radial gradient*) pada background atau tombol.
  - ❌ Tidak ada *glassmorphism* (`backdrop-blur` berlebihan) atau *neon glow*.
  - ❌ Tidak ada bayangan lembut abu-abu generik pada kartu utama (gunakan *hard offset shadow* solid `#051329`).

---

## 3. Color Palette & Design Tokens

| Token Name | Hex Code | Penggunaan Utama |
|---|---|---|
| `--color-brand-orange` | `#FF542E` | Aksen utama, kata sorotan pada judul section, pil aktif, highlight wearpack/brand |
| `--color-brand-peach` | `#FFA894` | Fill kartu Neo-Brutalist (Kompetensi, Wirausaha, highlight card) |
| `--color-ink-navy` | `#051329` | Teks judul gelap, border kartu (`1.5px–2px`), hard offset shadow, eyebrow pill, garis aksen judul |
| `--color-cta-blue` | `#007BFF` | Tombol aksi utama (*Primary CTA*) |
| `--color-surface-ice` | `#DFE8FF` | Kontainer section alternatif bersudut membulat besar (`rounded-[48px]`) |
| `--color-surface-white` | `#FFFFFF` | Kanvas utama, teks di atas background gelap/oranye/biru, kartu kontras |
| `--color-text-body` | `#1E293B` | Teks paragraf utama di atas permukaan terang / peach |
| `--color-text-muted` | `#475569` | Deskripsi sekunder, caption foto, metadata |
| `--color-placeholder` | `#F1F5F9` | Latar placeholder gambar & skeleton |

### Konfigurasi Cepat (Tailwind CSS / CSS Variables)

```css
:root {
  --brand-orange: #FF542E;
  --brand-peach: #FFA894;
  --ink-navy: #051329;
  --cta-blue: #007BFF;
  --surface-ice: #DFE8FF;
  --surface-white: #FFFFFF;
  --text-body: #1E293B;
  --text-muted: #475569;
}