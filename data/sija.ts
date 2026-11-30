// BAGIAN BANG ALIP START

import type { Achievement } from "@/types/sija";

export const achievements: Achievement[] = [];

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

    // BAGIAN ALIP 11 END



    // BAGIAN IDHAM START

    // BAGIAN IDHAM END



    // BAGIANDAPA START
    
    // BAGIANDAPA END