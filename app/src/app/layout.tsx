import { urlDoSite } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(urlDoSite()),
  title: { default: "Creator Staffy", template: "%s · Creator Staffy" },
  description: "Grave uma vez, poste dezenas: roteiro com dados, gravação guiada e multiplicação de vídeos para creators de TikTok Shop.",
  appleWebApp: { capable: true, title: "Staffy", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#0c0a26" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR">
      <body className="cs-frame">{children}</body>
    </html>
  );
}
