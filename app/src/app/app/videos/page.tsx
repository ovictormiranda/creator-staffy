import type { Metadata } from "next";
import { EmptyState } from "@/design-system";

export const metadata: Metadata = { title: "Vídeos", robots: { index: false, follow: false } };

export default function VideosPage() {
  return (
    <main className="app-pagina">
      <EmptyState icon="video" title="Vídeos chegam em breve" text="Aqui você vai revisar, baixar e marcar os vídeos postados." />
    </main>
  );
}
