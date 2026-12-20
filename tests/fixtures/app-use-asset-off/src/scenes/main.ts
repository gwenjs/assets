import { defineScene } from "#gwen/scene";
import { defineAsset, useAsset } from "@gwenjs/assets";

export const Main = defineScene("main", () => {
  useAsset(defineAsset("json", "/hero.json"));
});
