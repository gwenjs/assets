import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import type { AssetLoaders } from "./types.js";

function inert(kind: "json" | "image" | "audio", url: string): Promise<never> {
  return Promise.reject(
    new GwenAssetsError(AssetsErrorCodes.NOT_LOADED, `Asset ${kind} "${url}" is not loaded.`, {
      kind,
      url,
    }),
  );
}

/** Inert: every default loader rejects `NOT_LOADED`. The behaviour PR reads `fetch` and the decoders. */
export const defaultLoaders: AssetLoaders = {
  json: (url) => inert("json", url),
  image: (url) => inert("image", url),
  audio: (url) => inert("audio", url),
};
