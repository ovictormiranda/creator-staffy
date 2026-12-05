import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

// 11: testes sempre em UTC. O StreakBadge original (oráculo do design system) lê "AAAA-MM-DD" como meia-noite UTC
// e, no fuso de São Paulo (Mac), cai um dia antes do nosso; com o fuso fixo o resultado é o mesmo em qualquer máquina.
process.env.TZ = "UTC";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    // fileURLToPath (e não .pathname): a pasta do projeto no Mac tem espaço ("personal data"), que o .pathname vira %20
    alias: { "server-only": fileURLToPath(new URL("./test/server-only-stub.ts", import.meta.url)) },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.{ts,tsx}"],
  },
});
