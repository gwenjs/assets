import { useAsset } from "@gwenjs/assets";
import { defineScene } from "#gwen/scene";
import { HERO, HERO_AGAIN } from "../refs.js";

/** Holds one file under two keys, and frees both when it ends. */
export const Twins = defineScene(
  "twins",
  () => {
    useAsset(HERO);
    useAsset(HERO_AGAIN);
  },
  { assets: "release" },
);
