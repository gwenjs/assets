import { defineConfig } from "vitepress";

export default defineConfig({
  title: "@gwenjs/assets",
  description: "Typed asset references loaded during the scene preload, cached per engine",
  base: "/assets/",
  locales: {
    root: { label: "English", lang: "en" },
    fr: { label: "Francais", lang: "fr", link: "/fr/" },
  },
});
