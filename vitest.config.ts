import { defineConfig } from "vitest/config";
import { engineEntryAliases } from "@gwenjs/vite";

const shared = {
  environment: "node" as const,
  globals: false,
  include: ["tests/**/*.test.ts"],
  exclude: ["tests/**/*.wasm.test.ts", "tests/preload-off/**"],
};

/** The files that run with `__GWEN_SCENE_PRELOAD__` false, as `gwen:features` defines it for `features.scenePreload: false`. */
const preloadOff = { environment: "node" as const, globals: false, include: ["tests/preload-off/**/*.test.ts"] };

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
      {
        define: { __GWEN_DEV__: "true", __GWEN_SCENE_PRELOAD__: "false" },
        resolve: { alias: engineEntryAliases() },
        test: { name: "dev-preload-off", ...preloadOff },
      },
      {
        define: { __GWEN_DEV__: "false", __GWEN_SCENE_PRELOAD__: "false" },
        resolve: { alias: engineEntryAliases() },
        test: { name: "prod-preload-off", ...preloadOff },
      },
    ],
  },
});
