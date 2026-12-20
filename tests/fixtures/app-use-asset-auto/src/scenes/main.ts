import { defineScene } from "#gwen/scene";

export const Main = defineScene("main", () => {
  useAsset(defineAsset("json", "/hero.json"));
});
