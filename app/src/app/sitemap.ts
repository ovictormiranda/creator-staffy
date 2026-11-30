import type { MetadataRoute } from "next";
import { urlDoSite } from "@/lib/site";

const PAGINAS = ["/", "/contato", "/privacidade", "/termos"];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = urlDoSite();
  return PAGINAS.map((p) => ({ url: p === "/" ? `${base}/` : `${base}${p}` }));
}
