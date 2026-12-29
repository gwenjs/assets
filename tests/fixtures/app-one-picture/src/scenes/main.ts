import { defineAsset, useAsset } from "@gwenjs/assets";
import { defineScene } from "#gwen/scene";

/** One picture, named in the call: the only thing that brings the loader. */
export const Main = defineScene("main", () => {
  useAsset(defineAsset("image", "/hero.png"));
});
