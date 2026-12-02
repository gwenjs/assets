import { defineGwenModule } from "@gwenjs/kit/module";
import type { AssetsModuleOptions } from "./types.js";

export default defineGwenModule<AssetsModuleOptions>({
  meta: { name: "@gwenjs/assets", configKey: "assets" },
  setup(options, kit) {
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
