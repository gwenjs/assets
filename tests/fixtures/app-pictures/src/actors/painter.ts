import { defineActor } from "#gwen/actor";
import { useEngine } from "#gwen/core";
import { onRender } from "#gwen/system";
import { pictureOf } from "@gwenjs/renderer-core";
import { HERO } from "../refs.js";

/** Draws the hero in each frame, as a canvas renderer does. */
export const Painter = defineActor(() => {
  const picture = pictureOf(useEngine(), HERO);
  const context = new OffscreenCanvas(1, 1).getContext("2d");
  const drawn = { picture, pixel: [0, 0, 0, 0] };
  if (globalThis.lab !== undefined) globalThis.lab.drawn = drawn;
  onRender(() => {
    context?.clearRect(0, 0, 1, 1);
    if (picture.source !== undefined) context?.drawImage(picture.source, 0, 0);
    drawn.pixel = [...(context?.getImageData(0, 0, 1, 1).data ?? [])];
  });
});
