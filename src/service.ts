import type { GwenEngine } from "@gwenjs/core";
import type { AssetKind, AssetRef, AssetsService, AssetValue } from "@gwenjs/schema";
import { cacheLocal } from "./cache.js";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";

/** The `assets` service of `engine`. It reads the cache and never creates it. */
export function createAssetsService(engine: GwenEngine): AssetsService {
  function has(ref: AssetRef): boolean {
    return cacheLocal.peek(engine)?.isReady(ref.key) ?? false;
  }
  function get<K extends AssetKind>(ref: AssetRef<K>): AssetValue<K>;
  function get(ref: AssetRef): unknown {
    const found = cacheLocal.peek(engine)?.readyValue(ref.key);
    if (found === undefined) {
      throw new GwenAssetsError(
        AssetsErrorCodes.NOT_LOADED,
        `Asset ${ref.kind} "${ref.url}" is not loaded.`,
        { kind: ref.kind, url: ref.url, composable: "AssetsService.get" },
      );
    }
    return found.value;
  }
  return { has, get };
}
