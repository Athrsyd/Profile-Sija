import HeroSection from "@/components/sija/HeroSection";
import HeadWelcomeSection from "@/components/sija/HeadWelcomeSection";
import CompetencySection from "@/components/sija/CompetencySection";
import IdentitySection from "@/components/sija/IdentitySection";
import TeachersSection from "@/components/sija/TeachersSection";
import GraduateSection from "@/components/sija/GraduateSection";
import AchievementsSection from "@/components/sija/AchievementsSection";
import PartnersSection from "@/components/sija/PartnersSection";
import PracticeGallery from "@/components/sija/PracticeGallery";
import { getAchievements } from "@/data/achievements.server";

export default async function SijaPage() {
  const achievements = await getAchievements();

  return (
    <main id="main-content">
      <HeroSection />
      <HeadWelcomeSection />
      <CompetencySection />
      <IdentitySection />
      <TeachersSection />
      <GraduateSection />
      <AchievementsSection achievements={achievements} />
      <PartnersSection />
      <PracticeGallery />
    </main>
  );
}
