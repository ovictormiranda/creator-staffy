import type { NextConfig } from "next";
import { montarCabecalhos } from "./src/lib/cabecalhos";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return montarCabecalhos(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
