import { defineConfig } from "vitest/config";
import { engineEntryAliases } from "@gwenjs/vite";

const shared = {
  environment: "node" as const,
  globals: false,
  include: ["tests/**/*.test.ts"],
  exclude: ["tests/**/*.wasm.test.ts"],
};

export default defineConfig({
  test: {
    projects: [
      {
        define: { __GWEN_DEV__: "true" },
        resolve: { alias: engineEntryAliases() },
        test: {
          name: "dev",
          ...shared,
          typecheck: { enabled: true, include: ["tests/types/**/*.test-d.ts"], tsconfig: "tsconfig.test.json" },
        },
      },
      {
        define: { __GWEN_DEV__: "false" },
        resolve: { alias: engineEntryAliases() },
        test: { name: "prod", ...shared },
      },
    ],
  },
});
