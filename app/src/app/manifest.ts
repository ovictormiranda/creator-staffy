import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Creator Staffy",
    short_name: "Staffy",
    description: "Sua rotina de creator: agenda, roteiros e vídeos.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f7f7f5",
    theme_color: "#0c0a26",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
