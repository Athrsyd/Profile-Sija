import "server-only";

import { cacheLife } from "next/cache";
import type { Achievement } from "@/types/sija";

const achievements: Achievement[] = [];

export async function getAchievements(): Promise<Achievement[]> {
  "use cache";
  cacheLife("minutes");

  const url = process.env.SIJA_ACHIEVEMENTS_URL;
  if (!url) return achievements;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data: unknown = await response.json();
    if (!Array.isArray(data) || !data.every(isAchievement)) {
      throw new Error("Format JSON prestasi tidak valid");
    }

    return data;
  } catch (error) {
    console.warn("Gagal memuat data prestasi SIJA:", error);
    return achievements;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalText(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function isAchievement(value: unknown): value is Achievement {
  if (!isRecord(value)) return false;

  const { id, image, event, award, year, category, date, level, sourceUrl, kind } = value;
  const hasValidImage = image === null || (
    isRecord(image) && typeof image.src === "string" &&
    image.src.startsWith("/images/") && typeof image.alt === "string"
  );
  const hasValidSource = sourceUrl === undefined ||
    (typeof sourceUrl === "string" && /^https?:\/\//i.test(sourceUrl));

  if (
    typeof id !== "string" || typeof event !== "string" ||
    typeof award !== "string" || typeof category !== "string" ||
    typeof year !== "number" || !Number.isInteger(year) ||
    !hasValidImage || !hasValidSource || !isOptionalText(date) || !isOptionalText(level)
  ) return false;

  if (kind === "group") {
    return isOptionalText(value.teamName) && (
      value.members === undefined || (
        Array.isArray(value.members) && value.members.every(
          (member: unknown) => isRecord(member) &&
            typeof member.name === "string" && isOptionalText(member.studentClass),
        )
      )
    );
  }

  return (kind === undefined || kind === "individual") &&
    isOptionalText(value.name) && isOptionalText(value.studentClass);
}
