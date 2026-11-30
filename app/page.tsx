import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import HeroSection from "@/components/sija/HeroSection";
import HeadWelcomeSection from "@/components/sija/HeadWelcomeSection";
import CompetencySection from "@/components/sija/CompetencySection";
import IdentitySection from "@/components/sija/IdentitySection";
import TeachersSection from "@/components/sija/TeachersSection";
import GraduateSection from "@/components/sija/GraduateSection";
import AchievementsSection from "@/components/sija/AchievementsSection";
import PartnersSection from "@/components/sija/PartnersSection";
import PracticeGallery from "@/components/sija/PracticeGallery";

export default function Home() {
  return (
    <>
      {/* <Navbar /> */}
      <main id="main-content">
        <HeroSection />
        <HeadWelcomeSection />
        <CompetencySection />
        <IdentitySection />
        <TeachersSection />
        <GraduateSection />
        <AchievementsSection />
        <PartnersSection />
        <PracticeGallery />
      </main>
      {/* <Footer /> */}
    </>
  );
}
