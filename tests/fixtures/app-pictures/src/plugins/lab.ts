import * as assets from "@gwenjs/assets";
import { asFullEngine } from "#gwen/core";
import type { GwenEngine } from "#gwen/core";
import { definePlugin } from "@gwenjs/kit/plugin";

/** What the tests drive in the page: the engine of the game, and what the game imports. */
export interface Lab {
  readonly engine: GwenEngine;
  readonly assets: typeof assets;
}

declare global {
  var lab: Lab | undefined;
}

export default definePlugin(() => ({
  name: "pictures:lab",
  setup(engine) {
    globalThis.lab = { engine: asFullEngine(engine), assets };
  },
}));
