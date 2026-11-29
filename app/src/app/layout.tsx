import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Creator Staffy",
  description: "Grave uma vez, poste dezenas: o estúdio da creator de TikTok Shop.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR">
      <body className="cs-frame">{children}</body>
    </html>
  );
}
