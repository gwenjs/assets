import { useAsset } from "@gwenjs/assets";
import { useActor } from "#gwen/actor";
import { defineScene, onEnter } from "#gwen/scene";
import { Painter } from "../actors/painter.js";
import { HERO } from "../refs.js";

/** Preloads the hero, draws it, and frees it when it ends. */
export const Level = defineScene(
  "level",
  () => {
    useAsset(HERO);
    const painter = useActor(Painter);
    onEnter(() => void painter.spawn());
  },
  { assets: "release" },
);
