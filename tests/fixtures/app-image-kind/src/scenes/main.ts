import { defineAsset, useAsset } from "@gwenjs/assets";
import { defineScene } from "#gwen/scene";

/** The files of a level: the kind comes from data, so the build cannot read it. */
const FILES = new Map([
  ["image", "/hero.png"],
  ["json", "/level.json"],
]);

export const Main = defineScene("main", () => {
  for (const [kind, url] of FILES) useAsset(defineAsset(kind, url));
});
