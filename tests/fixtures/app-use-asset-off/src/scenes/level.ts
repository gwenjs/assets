import { defineScene } from "#gwen/scene";

export const Level = defineScene("level", () => {
  useAsset(defineAsset("json", "/map.json"));
});
