import type { GwenEngine } from "@gwenjs/core";
import type { AssetKind, AssetRef, AssetValue } from "@gwenjs/schema";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";

/** Inert: rejects `NOT_LOADED`. The behaviour PR loads `ref` through the per-engine cache of `engine`. */
export function preloadAsset<K extends AssetKind>(
  _engine: GwenEngine,
  ref: AssetRef<K>,
): Promise<AssetValue<K>> {
  return Promise.reject(
    new GwenAssetsError(
      AssetsErrorCodes.NOT_LOADED,
      `Asset ${ref.kind} "${ref.url}" is not loaded.`,
      { kind: ref.kind, url: ref.url, composable: "preloadAsset" },
    ),
  );
}
