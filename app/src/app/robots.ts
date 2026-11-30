import type { MetadataRoute } from "next";
import { urlDoSite } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app", "/entrar", "/design-system", "/auth/", "/api/"] },
    sitemap: `${urlDoSite()}/sitemap.xml`,
  };
}
