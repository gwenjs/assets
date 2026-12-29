import { useActor } from "#gwen/actor";
import { defineScene, onEnter } from "#gwen/scene";
import { Painter } from "../actors/painter.js";

/** Still draws the hero, and preloads nothing. */
export const Next = defineScene("next", () => {
  const painter = useActor(Painter);
  onEnter(() => void painter.spawn());
});
