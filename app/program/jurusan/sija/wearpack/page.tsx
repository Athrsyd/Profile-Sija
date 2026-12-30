import type { Metadata } from "next";
import WearpackTryOnView from "@/components/sija/wearpack/WearpackTryOnView";

export const metadata: Metadata = {
  title: "Coba Wearpack 3D AR | SIJA SMKN 26 Jakarta",
  description:
    "Coba langsung seragam wearpack resmi Jurusan SIJA SMKN 26 Jakarta secara real-time dengan teknologi 3D AR MediaPipe atau inspeksi model 3D 360°.",
};

export default function WearpackTryOnPage() {
  return <WearpackTryOnView />;
}
