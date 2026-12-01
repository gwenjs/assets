import type { GwenEngine } from "@gwenjs/core";
import type { AssetKind, AssetRef, AssetValue } from "@gwenjs/schema";
import { cacheLocal } from "./cache.js";

/**
 * Loads `ref` through the per-engine cache of `engine`: one loader call per key.
 * Rejects `CORE:PLUGIN_NOT_FOUND` when the assets plugin is not installed on `engine`.
 */
export function preloadAsset<K extends AssetKind>(
  engine: GwenEngine,
  ref: AssetRef<K>,
): Promise<AssetValue<K>>;
export async function preloadAsset(engine: GwenEngine, ref: AssetRef): Promise<unknown> {
  engine.inject("assets");
  return cacheLocal.get(engine).load(ref);
}
