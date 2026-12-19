import { defineConfig } from "@gwenjs/app";

export default defineConfig({
  mainScene: "main",
  modules: ["@gwenjs/assets"],
  features: { scenePreload: false },
});
