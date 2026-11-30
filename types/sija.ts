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
