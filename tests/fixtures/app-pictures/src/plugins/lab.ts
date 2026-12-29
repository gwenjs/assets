import * as assets from "@gwenjs/assets";
import { asFullEngine } from "#gwen/core";
import type { GwenEngine } from "#gwen/core";
import { definePlugin } from "@gwenjs/kit/plugin";
import { pictureOf } from "@gwenjs/renderer-core";
import type { Picture } from "@gwenjs/renderer-core";

/** What the tests drive in the page: the engine of the game, and what the game imports. */
export interface Lab {
  readonly engine: GwenEngine;
  readonly assets: typeof assets;
  /** What a renderer calls. */
  readonly pictureOf: typeof pictureOf;
  /** The picture that the last actor draws, and what it drew in the last frame: red, green, blue, alpha. */
  drawn?: { readonly picture: Picture; pixel: readonly number[] };
}

declare global {
  var lab: Lab | undefined;
}

export default definePlugin(() => ({
  name: "pictures:lab",
  setup(engine) {
    globalThis.lab = { engine: asFullEngine(engine), assets, pictureOf };
  },
}));
