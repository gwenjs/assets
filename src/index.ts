export { createAssetsPlugin } from "./plugin.js";
export { defineAsset } from "./asset-ref.js";
export { useAsset } from "./use-asset.js";
export { preloadAsset } from "./preload-asset.js";
export { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
export type { AssetsErrorCode } from "./errors.js";
// Not an extension point: it keeps `dist/extension.d.ts` (and the `assets:extension` key) in a program that imports only the root.
export type { AssetsExtensionService } from "./extension.js";
export type {
  AssetHandle,
  AssetLoaders,
  AssetsModuleOptions,
  AssetsOptions,
  AssetsOptionsInput,
  AssetsRelease,
} from "./types.js";
