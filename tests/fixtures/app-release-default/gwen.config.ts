import { defineConfig } from "@gwenjs/app";

export default defineConfig({
  mainScene: "main",
  modules: ["@gwenjs/assets"],
  assets: { release: "release" },
});
