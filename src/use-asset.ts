import { useEngine } from "#gwen/core";
import { onPreload } from "#gwen/scene";
import { useService } from "#gwen/system";
import { GwenContextError, tryUseEngine } from "@gwenjs/kit";
import type { AssetKind, AssetRef, AssetValue } from "@gwenjs/schema";
import { cacheLocal } from "./cache.js";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import type { AssetHandle } from "./types.js";

function read<K extends AssetKind>(ref: AssetRef<K>): AssetValue<K>;
function read(ref: AssetRef): unknown {
  const found = cacheLocal.peek(useEngine("AssetHandle.value"))?.readyValue(ref.key);
  if (found === undefined) {
    throw new GwenAssetsError(
      AssetsErrorCodes.NOT_LOADED,
      `Asset ${ref.kind} "${ref.url}" is not loaded.`,
      { kind: ref.kind, url: ref.url, composable: "AssetHandle.value" },
    );
  }
  return found.value;
}

/**
 * Declares that the scene needs `ref`. The asset loads during the scene preload, through the
 * per-engine cache, and the returned handle is ready when `onEnter` runs.
 * Scene factory only: the engine is read when the preload runs, never when the factory runs.
 */
export function useAsset<K extends AssetKind>(ref: AssetRef<K>): AssetHandle<K> {
  const preload = typeof __GWEN_SCENE_PRELOAD__ !== "undefined" ? __GWEN_SCENE_PRELOAD__ : true;
  if (__GWEN_DEV__ && !preload) {
    throw new GwenAssetsError(
      AssetsErrorCodes.FEATURE_DISABLED,
      'useAsset() needs the build feature "scenePreload", which is off in this build.',
      { kind: ref.kind, url: ref.url, composable: "useAsset" },
    );
  }
  try {
    onPreload(async (event) => {
      const engine = useEngine("useAsset");
      useService("assets");
      event.progress(ref.key, 0, 1);
      await cacheLocal.get(engine).load(ref);
      event.progress(ref.key, 1, 1);
    });
  } catch (error) {
    if (error instanceof GwenContextError) throw new GwenContextError(error.code, "useAsset");
    throw error;
  }
  return {
    ref,
    get ready(): boolean {
      if (tryUseEngine() === undefined) return false;
      return cacheLocal.peek(useEngine("AssetHandle.ready"))?.isReady(ref.key) ?? false;
    },
    get value(): AssetValue<K> {
      return read(ref);
    },
  };
}
