import { defineGwenModule } from "@gwenjs/kit/module";
import type { AssetsModuleOptions } from "./types.js";

export type { AssetsModuleOptions } from "./types.js";

const RELEASE_RULES = ["@gwenjs/core", "#gwen"].map((from) => ({
  call: "defineScene",
  from,
  option: "assets",
  argument: 2,
  value: "release",
  what: 'defineScene(..., { assets: "release" })',
}));

/** The kind is the first argument. One that the build cannot read turns the feature on. */
const PICTURE_RULE = {
  call: "defineAsset",
  from: "@gwenjs/assets",
  argument: 0,
  value: "image",
  what: 'defineAsset("image", ...)',
};

export default defineGwenModule<AssetsModuleOptions>({
  meta: { name: "@gwenjs/assets", configKey: "assets" },
  // A use of useAsset needs the core scene preload: the module adds that rule, the core owns the flag.
  features: [
    {
      name: "scenePreload",
      uses: [{ import: "useAsset", from: "@gwenjs/assets", what: "useAsset()" }],
    },
    // The scene option or the module default turns the release on: a game without either pays 0 byte.
    { name: "assetsRelease", flag: "__GWEN_ASSETS_RELEASE__", uses: RELEASE_RULES },
    { name: "assetsPictures", flag: "__GWEN_ASSETS_PICTURES__", uses: [PICTURE_RULE] },
  ],
  validate(options) {
    const value: unknown = options.release;
    if (value === undefined || value === "keep" || value === "release") return [];
    const received = typeof value === "string" ? JSON.stringify(value) : String(value);
    return [
      { path: "release", expected: '"keep" or "release"', received, owner: "@gwenjs/assets" },
    ];
  },
  setup(options, kit) {
    if (options.release === "release") kit.useFeature("assetsRelease");
    kit.addPlugin({
      src: "@gwenjs/assets",
      export: "createAssetsPlugin",
      name: "@gwenjs/assets",
      provides: ["assets", "assets:extension"],
      options,
    });
    kit.addAutoImports([
      { name: "defineAsset", from: "@gwenjs/assets" },
      { name: "useAsset", from: "@gwenjs/assets" },
    ]);
  },
});
