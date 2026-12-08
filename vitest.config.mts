import { defineConfig } from "vitest/config";
import path from "node:path";

const alias = { "@": path.resolve(import.meta.dirname) };

export default defineConfig({
  test: {
    globals: true,
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", globals: true, include: ["tests/unit/**/*.test.ts"] },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          globals: true,
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/globalSetup.ts"],
          setupFiles: ["tests/integration/env.ts"],
          fileParallelism: false,
        },
      },
      {
        resolve: { alias },
        test: { name: "ia", globals: true, include: ["tests/ia/**/*.test.ts"] },
      },
    ],
  },
});
