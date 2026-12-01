import { defineConfig } from "vitest/config";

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
        test: {
          name: "dev",
          ...shared,
          typecheck: { enabled: true, include: ["tests/types/**/*.test-d.ts"], tsconfig: "tsconfig.test.json" },
        },
      },
      { define: { __GWEN_DEV__: "false" }, test: { name: "prod", ...shared } },
    ],
  },
});
