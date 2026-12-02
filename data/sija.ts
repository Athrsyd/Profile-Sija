// BAGIAN BANG ALIP START

import type {
  Achievement,
  GraduatePath,
  Partner,
  PracticeGalleryItem,
} from "@/types/sija";
import practiceSampleImage from "./image.png";
import optimusLogo from "../public/mitra/PT. Optimus Teknologi Pro.png";

export const partners: Partner[] = [
  "PT Braja Mukti Cakra.png",
  "PT Compnet Nusantara Integrator.png",
  "PT Inul Vizta Internasional.png",
  "PT Melon Branding Agency.webp",
  "PT Metrocom.png",
  "PT Monstera Tech.png",
  "PT Sadikun.jpg",
  "PT Toyota Tsusho.jpg",
  "PT. Ide Solusi Integrasi.png",
  "PT. muarateweh spring.jpg",
  "PT. Neo Integra.webp",
  "PT. Optimus Teknologi Pro.png",
  "PT. Tegar Solusi Indonesia.png",
  "PT. Golden Solusi Indonesia.png"
].map((file) => ({
  id: file,
  name: file.replace(/\.[^.]+$/, "").replace("muarateweh spring", "Muarateweh Spring"),
  logo: {
    src: file === "PT. Optimus Teknologi Pro.png"
      ? optimusLogo
      : `/mitra/${encodeURIComponent(file)}`,
  },
}));

const demoAchievement: Achievement = {
  id: "demo",
  image: null,
  kind: "individual",
  name: "Siswa Contoh",
  studentClass: "XI SIJA 1",
  event: "Demo",
  year: 2026,
  award: "Juara 1",
  category: "Pengembangan Web",
  level: "Tingkat Contoh",
};

export const demoAchievements: Achievement[] = [
  demoAchievement,
  {
    id: "demo-kelompok",
    image: null,
    kind: "group",
    event: "Demo Kelompok",
    year: 2026,
    award: "Juara 1",
    category: "Pengembangan Web",
    level: "Tingkat Contoh",
    teamName: "Tim Contoh",
    members: [
      { name: "Anggota Contoh 1", studentClass: "XI SIJA 1" },
      { name: "Anggota Contoh 2", studentClass: "XI SIJA 2" },
    ],
  },
];

    // BAGIAN BANG ALIP END

    // BAGIAN ALIP 11 START

const googleSearchUrl = (query: string): string =>
  `https://www.google.com/search?q=${encodeURIComponent(query)}`;

export const graduatePaths: GraduatePath[] = [
  {
    id: "bekerja",
    name: "Bekerja",
    data: {
      title: "Profesi Lulusan SIJA",
      readyFor: "SIAP INDUSTRI",
      iconReadyFor: "briefcase",
      description:"Lulusan dibekali sertifikasi dan pengalaman PKL industri untuk langsung mengisi posisi teknis berikut:",
      data: [
        {
          id: 1,
          name: "Network Engineer",
          searchText: googleSearchUrl(
            "Apa itu Profesi Network Engineer dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 2,
          name: "System Administrator",
          searchText: googleSearchUrl(
            "Apa itu Profesi System Administrator dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 3,
          name: "Cloud Architect",
          searchText: googleSearchUrl(
            "Apa itu Profesi Cloud Architect dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 4,
          name: "Cybersecurity Analyst",
          searchText: googleSearchUrl(
            "Apa itu Profesi Cybersecurity Analyst dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 5,
          name: "Web & Backend Developer",
          searchText: googleSearchUrl(
            "Apa itu Profesi Web & Backend Developer dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 6,
          name: "Frontend Developer",
          searchText: googleSearchUrl(
            "Apa itu Profesi Frontend Developer dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 7,
          name: "DevOps Engineer",
          searchText: googleSearchUrl(
            "Apa itu Profesi DevOps Engineer dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 8,
          name: "Database Administrator",
          searchText: googleSearchUrl(
            "Apa itu Profesi Database Administrator dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 9,
          name: "IoT & Embedded Engineer",
          searchText: googleSearchUrl(
            "Apa itu Profesi IoT & Embedded Engineer dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 10,
          name: "Mobile App Developer",
          searchText: googleSearchUrl(
            "Apa itu Profesi Mobile App Developer dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 11,
          name: "IT Support & Helpdesk",
          searchText: googleSearchUrl(
            "Apa itu Profesi IT Support & Helpdesk dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
        {
          id: 12,
          name: "IT Project Specialist",
          searchText: googleSearchUrl(
            "Apa itu Profesi IT Project Specialist dan apakah masih relevan di 4 tahun yang akan datang?"
          ),
        },
      ],
    },
  },
  {
    id: "melanjutkan",
    name: "Melanjutkan",
    data: {
      title: "Jurusan Kuliah Lulusan SIJA",
      readyFor: "SIAP KULIAH",
      iconReadyFor: "graduation-cap",
      description:"Bekal dasar pemrograman, jaringan, dan sistem informasi memudahkan lulusan melanjutkan ke jenjang S1, D4, maupun D3 pada program studi berikut:",
      data: [
        {
          id: 1,
          name: "S1 Teknik Informatika",
          searchText: googleSearchUrl(
            "Apa itu Jurusan S1 Teknik Informatika dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 2,
          name: "S1 Sistem Informasi",
          searchText: googleSearchUrl(
            "Apa itu Jurusan S1 Sistem Informasi dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 3,
          name: "S1 Ilmu Komputer",
          searchText: googleSearchUrl(
            "Apa itu Jurusan S1 Ilmu Komputer dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 4,
          name: "S1 Teknologi Informasi",
          searchText: googleSearchUrl(
            "Apa itu Jurusan S1 Teknologi Informasi dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 5,
          name: "S1 Rekayasa Perangkat Lunak",
          searchText: googleSearchUrl(
            "Apa itu Jurusan S1 Rekayasa Perangkat Lunak dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 6,
          name: "S1 Keamanan Siber & Jaringan",
          searchText: googleSearchUrl(
            "Apa itu Jurusan S1 Keamanan Siber dan Jaringan dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 7,
          name: "D4 Rekayasa Keamanan Siber",
          searchText: googleSearchUrl(
            "Apa itu Jurusan D4 Rekayasa Keamanan Siber dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 8,
          name: "D4 Teknik Komputer",
          searchText: googleSearchUrl(
            "Apa itu Jurusan D4 Teknik Komputer dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 9,
          name: "D4 Teknologi Rekayasa Komputer",
          searchText: googleSearchUrl(
            "Apa itu Jurusan D4 Teknologi Rekayasa Komputer dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 10,
          name: "D3 Manajemen Informatika",
          searchText: googleSearchUrl(
            "Apa itu Jurusan D3 Manajemen Informatika dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
        {
          id: 11,
          name: "D3 Sistem Informasi",
          searchText: googleSearchUrl(
            "Apa itu Jurusan D3 Sistem Informasi dan apakah masih relevan dengan lulusan Sistem Informasi Jaringan dan Aplikasi?"
          ),
        },
      ],
    },
  },
  {
    id: "wirausaha",
    name: "Wirausaha",
    data: {
      title: "Peluang Wirausaha Digital",
      readyFor: "SIAP BERWIRAUSAHA",
      iconReadyFor: "rocket",
      description:"Dengan keterampilan teknis dan proyek nyata selama 4 tahun, lulusan mampu membangun usaha digital mandiri di bidang berikut:",
      data: [
        {
          id: 1,
          name: "IT Consultant & Managed Service",
          searchText: googleSearchUrl(
            "Apa itu bisnis IT Consultant & Managed Service dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 2,
          name: "Web & App Development Agency",
          searchText: googleSearchUrl(
            "Apa itu bisnis Web & App Development Agency dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 3,
          name: "Network & Mikrotik Integrator",
          searchText: googleSearchUrl(
            "Apa itu bisnis Network & Mikrotik Integrator dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 4,
          name: "IoT & Smart System Maker",
          searchText: googleSearchUrl(
            "Apa itu bisnis IoT & Smart System Maker dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 5,
          name: "SaaS & Digital Product Founder",
          searchText: googleSearchUrl(
            "Apa itu bisnis SaaS & Digital Product Founder dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 6,
          name: "IT Training & Tech Mentor",
          searchText: googleSearchUrl(
            "Apa itu bisnis IT Training & Tech Mentor dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 7,
          name: "Cloud Hosting & Server Provider",
          searchText: googleSearchUrl(
            "Apa itu bisnis Cloud Hosting & Server Provider dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 8,
          name: "Cybersecurity Audit & Solution",
          searchText: googleSearchUrl(
            "Apa itu bisnis Cybersecurity Audit & Solution dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 9,
          name: "Software House & Custom ERP",
          searchText: googleSearchUrl(
            "Apa itu bisnis Software House & Custom ERP dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
        {
          id: 10,
          name: "Jasa Instalasi Jaringan & CCTV",
          searchText: googleSearchUrl(
            "Apa itu bisnis Jasa Instalasi Jaringan & CCTV dan bagaimana lulusan SIJA SMK bisa sukses di bidang ini?"
          ),
        },
      ],
    },
  },
];

export const practiceGallery: PracticeGalleryItem[] = [
  {
    src: null,
    title: "Konfigurasi Rack Server & MikroTik",
    caption:
      "Siswa melakukan konfigurasi routing, VLAN, serta manajemen bandwidth pada rack server dan perangkat MikroTik di laboratorium jaringan.",
    ratio: 3 / 4,
  },
  {
    src: practiceSampleImage,
    title: "Instalasi Linux Server & Virtualisasi",
    caption:
      "Deployment layanan jaringan berbasis Linux Server dan pengelolaan mesin virtual untuk simulasi infrastruktur cloud sekolah.",
    ratio: 16 / 9,
  },
  {
    src: null,
    title: "Monitoring Server & Dashboard",
    caption:
      "Pemantauan performa server, trafik jaringan, dan metrik sistem secara real-time melalui dashboard observabilitas.",
    ratio: 4 / 3,
  },
  {
    src: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQbjV9EQKxG92myIjl_8n-U07T8ql6p6b_uaxmhiDJM8g&s=10",
    title: "Pair Programming Proyek Aplikasi Web",
    caption:
      "Kolaborasi siswa membangun aplikasi web full-stack menggunakan workflow modern, version control, dan code review berpasangan.",
    ratio: 1,
  },
  {
    src: null,
    title: "Prototipe Smart Home IoT",
    caption:
      "Pengembangan prototipe rumah pintar berbasis sensor terintegrasi yang dapat dikendalikan jarak jauh melalui aplikasi web.",
    ratio: 3 / 4,
  },
  {
    src: null,
    title: "Perakitan Mikrokontroler & Sensor",
    // category: "IOT & HARDWARE",
    caption:
      "Praktik perakitan rangkaian sensor, aktuator, dan pemrograman mikrokontroler untuk sistem otomasi berbasis Internet of Things.",
    ratio: 4 / 3,
  },
  {
    src: null,
    title: "Crimping & Instalasi Kabel UTP",
    caption:
      "Praktikum pengkabelan terstruktur, crimping konektor RJ45, dan pengujian konektivitas jaringan lokal menggunakan LAN tester.",
    ratio: 4 / 3,
  },
];

    // BAGIAN ALIP 11 END



    // BAGIAN IDHAM START

    // BAGIAN IDHAM END



    // BAGIANDAPA START
    
    // BAGIANDAPA END
