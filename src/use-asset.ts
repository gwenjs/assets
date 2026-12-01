import { onPreload } from "@gwenjs/core/scene";
import { GwenContextError } from "@gwenjs/kit";
import type { AssetKind, AssetRef } from "@gwenjs/schema";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import type { AssetHandle } from "./types.js";

/** Inert: checks the scene context, registers nothing useful, never ready. */
export function useAsset<K extends AssetKind>(ref: AssetRef<K>): AssetHandle<K> {
  try {
    onPreload(() => {});
  } catch (error) {
    if (error instanceof GwenContextError) throw new GwenContextError(error.code, "useAsset");
    throw error;
  }
  return {
    ref,
    ready: false,
    get value(): never {
      throw new GwenAssetsError(
        AssetsErrorCodes.NOT_LOADED,
        `Asset ${ref.kind} "${ref.url}" is not loaded.`,
        { kind: ref.kind, url: ref.url, composable: "AssetHandle.value" },
      );
    },
  };
}
