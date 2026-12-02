// BAGIAN BANG ALIP START

import type { StaticImageData } from "next/image";

export type Partner = {
  id: string;
  name: string;
  logo?: { src: string | StaticImageData; alt?: string };
  industry?: string;
  collaboration?: string;
  website?: string;
};

export type Achievement = {
  id: string;
  image: { src: string; alt: string } | null;
  event: string;
  year: number;
  date?: string; // ISO 8601 calendar date (YYYY-MM-DD)
  award: string;
  category: string;
  level?: string;
  sourceUrl?: string;
} & (
  | { kind?: "individual"; name?: string; studentClass?: string }
  | {
      kind: "group";
      teamName?: string;
      members?: { name: string; studentClass?: string }[];
    }
);


    // BAGIAN BANG ALIP END

    // BAGIAN ALIP 11 START

    export type GraduatePath = {
      id: string;
      name: string;
      data: {
        title: string;
        readyFor: string;
        iconReadyFor: string;
        description: string;
        data: {
          id: number;
          name: string;
          searchText: string;
        }[];
      };
    };

    export type PracticeGalleryItem = {
      src: string | StaticImageData | null;
      title: string;
      caption?: string;
      category?: string;
      /** Rasio fallback (width / height) saat src masih null; foto asli otomatis mengikuti rasio naturalnya */
      ratio?: number;
    };

    // BAGIAN ALIP 11 END



    // BAGIAN IDHAM START

    // BAGIAN IDHAM END



    // BAGIANDAPA START
    
    // BAGIANDAPA END
