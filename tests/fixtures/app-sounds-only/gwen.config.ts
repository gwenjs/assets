import { defineConfig } from "@gwenjs/app";
import assets from "@gwenjs/assets/module";

export default defineConfig({
  mainScene: "main",
  modules: [assets()],
  features: { assetsPictures: false },
});
