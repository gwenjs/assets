import type { AssetKind, AssetRef, AssetValue } from "@gwenjs/schema";

/** One loader per built-in kind. A loader reads the globals it needs inside the call, never at import. */
export interface AssetLoaders {
  json(url: string): Promise<AssetValue<"json">>;
  image(url: string): Promise<ImageBitmap>;
  audio(url: string): Promise<AudioBuffer>;
}

/**
 * What happens to the assets of a scene once it ends. `keep`: they stay cached until the engine
 * stops. `release`: an asset is freed when no live or sleeping scene holds it.
 */
export type AssetsRelease = "keep" | "release";

/** Resolved options of {@link createAssetsPlugin}. */
export interface AssetsOptions {
  loaders: Partial<AssetLoaders>;
  /** The default of the scenes that set no `assets` option. Absent: `keep`. */
  release?: AssetsRelease;
}

/** What a caller passes to {@link createAssetsPlugin}. */
export interface AssetsOptionsInput {
  loaders?: Partial<AssetLoaders>;
  release?: AssetsRelease;
}

/**
 * What the call of the module may hold in `gwen.config.ts`: `modules: [assets({ release: "release" })]`.
 * Loaders are functions, so they are injected only by calling `createAssetsPlugin({ loaders })` from code.
 */
export interface AssetsModuleOptions {
  /** The default of the scenes that set no `assets` option. Absent: `keep`. */
  release?: AssetsRelease;
}

/** Handle returned by {@link useAsset}. It reads the engine that is current at read time. */
export interface AssetHandle<K extends AssetKind = AssetKind> {
  readonly ref: AssetRef<K>;
  /** `false` before the preload settled, and when no engine is current. Never throws. */
  readonly ready: boolean;
  /** Throws `ASSETS:NOT_LOADED` when the asset is not ready. */
  readonly value: AssetValue<K>;
}

// Inline, not in a side-effect file: `dist/types.d.ts` carries it to every program that imports the root.
declare module "@gwenjs/schema" {
  interface GwenSceneOptions {
    /** `release`: an asset of the scene is freed once no live or sleeping scene holds it. Default: the `release` option of the module call, else `keep`. */
    readonly assets?: AssetsRelease;
  }
  interface GwenFeatureRegistry {
    /** The scene option `assets: "release"` and the module default `assets({ release: "release" })`. */
    assetsRelease: boolean;
    /** The loader of pictures, that `pictureOf` of `@gwenjs/renderer-core` shares with the renderers. */
    assetsPictures: boolean;
  }
}
