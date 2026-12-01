import { definePlugin } from "@gwenjs/kit/plugin";
import type { AssetsService } from "@gwenjs/schema";
import "./augment.js";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import type { AssetsOptions } from "./types.js";

const DEFAULTS: AssetsOptions = { loaders: {} };

function createInertService(): AssetsService {
  return {
    has: () => false,
    get(ref) {
      throw new GwenAssetsError(
        AssetsErrorCodes.NOT_LOADED,
        `Asset ${ref.kind} "${ref.url}" is not loaded.`,
        { kind: ref.kind, url: ref.url, composable: "AssetsService.get" },
      );
    },
  };
}

/** Assets plugin. Inert: no cache, no options check. The behaviour PRs replace the service. */
export const createAssetsPlugin = definePlugin(
  {
    provides: ["assets"],
    options: { defaults: DEFAULTS, validate: () => [] },
  },
  () => ({
    name: "@gwenjs/assets",
    setup(engine) {
      engine.provide("assets", createInertService());
    },
  }),
);
