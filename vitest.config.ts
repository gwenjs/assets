import { defineConfig } from "vitest/config";
import { engineEntryAliases } from "@gwenjs/vite";

const shared = {
  environment: "node" as const,
  globals: false,
  include: ["tests/**/*.test.ts"],
  exclude: ["tests/**/*.wasm.test.ts", "tests/preload-off/**", "tests/release-off/**", "tests/pictures-off/**"],
};

/** The files that run with `__GWEN_SCENE_PRELOAD__` false, as `gwen:features` defines it for `features.scenePreload: false`. */
const preloadOff = { environment: "node" as const, globals: false, include: ["tests/preload-off/**/*.test.ts"] };

/** The files that run with `__GWEN_ASSETS_RELEASE__` false, as for `features.assetsRelease: false`. */
const releaseOff = { ...preloadOff, include: ["tests/release-off/**/*.test.ts"] };
const releaseOffProjects = ["true", "false"].map((dev) => ({
  define: { __GWEN_DEV__: dev, __GWEN_ASSETS_RELEASE__: "false" },
  resolve: { alias: engineEntryAliases() },
  test: { name: `${dev === "true" ? "dev" : "prod"}-release-off`, ...releaseOff },
}));

/** The files that run with `__GWEN_ASSETS_PICTURES__` false, as for `features.assetsPictures: false`. */
const picturesOffProjects = ["true", "false"].map((dev) => ({
  define: { __GWEN_DEV__: dev, __GWEN_ASSETS_PICTURES__: "false" },
  resolve: { alias: engineEntryAliases() },
  test: { name: `${dev === "true" ? "dev" : "prod"}-pictures-off`, ...preloadOff, include: ["tests/pictures-off/**/*.test.ts"] },
}));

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
      ...releaseOffProjects,
      ...picturesOffProjects,
    ],
  },
});
