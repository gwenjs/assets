import { defineAsset, useAsset } from "@gwenjs/assets";
import { defineScene, onEnter } from "#gwen/scene";

/** A game with sounds and data, and no picture. */
export const Main = defineScene("main", () => {
  const jump = useAsset(defineAsset("audio", "/jump.wav"));
  const level = useAsset(defineAsset("json", "/level.json"));
  onEnter(() => console.log(jump.value, level.value));
});
