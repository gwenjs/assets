import type { AssetKind, AssetRef, AssetValue } from "@gwenjs/schema";

/** One loader per built-in kind. A loader reads the globals it needs inside the call, never at import. */
export interface AssetLoaders {
  json(url: string): Promise<AssetValue<"json">>;
  image(url: string): Promise<ImageBitmap>;
  audio(url: string): Promise<AudioBuffer>;
}

/** Resolved options of {@link createAssetsPlugin}. */
export interface AssetsOptions {
  loaders: Partial<AssetLoaders>;
}

/** What a caller passes to {@link createAssetsPlugin}. */
export interface AssetsOptionsInput {
  loaders?: Partial<AssetLoaders>;
}

/**
 * What `gwen.config.ts` `assets` may hold. Nothing today: loaders are functions, so they are
 * injected only by calling `createAssetsPlugin({ loaders })` from code.
 */
export type AssetsModuleOptions = Record<string, never>;

/** Handle returned by {@link useAsset}. It reads the engine that is current at read time. */
export interface AssetHandle<K extends AssetKind = AssetKind> {
  readonly ref: AssetRef<K>;
  /** `false` before the preload settled, and when no engine is current. Never throws. */
  readonly ready: boolean;
  /** Throws `ASSETS:NOT_LOADED` when the asset is not ready. */
  readonly value: AssetValue<K>;
}
