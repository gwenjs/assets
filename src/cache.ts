import { createEngineLocal } from "#gwen/core";
import type { AssetKind, AssetRef, GwenPluginEngine } from "@gwenjs/schema";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import { createExtensionRegistry } from "@gwenjs/kit/plugin";
import type { ExtensionRegistry } from "@gwenjs/kit/plugin";
import type { AssetKindLoader } from "./extension.js";
import { defaultLoaders, loaderFor, noLoader, wrapLoaderError } from "./loaders.js";
import type { Loader } from "./loaders.js";
import { pictures } from "./pictures.js";
import type { AssetLoaders } from "./types.js";

interface Entry {
  readonly ref: AssetRef;
  /** `pictureOf` loads it, so the engine owns the value. */
  readonly shared: boolean;
  readonly promise: Promise<unknown>;
  ready: boolean;
  value: unknown;
}

/** Name of the loader registry (diagnostic label). */
export const LOADERS = "assets:loaders";

/** Closes an `ImageBitmap`. An `HTMLImageElement` from a custom loader has no `close`: nothing to do. */
function close(kind: AssetKind, value: unknown): void {
  if (kind !== "image" || typeof value !== "object" || value === null) return;
  if ("close" in value && typeof value.close === "function") value.close();
}

/** The loaded assets of one engine, and the loaders that fill them. */
export class AssetCache {
  /** The loaders the game injected, by built-in kind. They win over every registration. */
  loaders: Partial<AssetLoaders> = {};
  /** The loaders extensions registered on this engine. The plugin `setup` replaces it, so it starts empty on every install. */
  registry: ExtensionRegistry<AssetKindLoader> = createExtensionRegistry({ name: LOADERS });
  /** Read and emptied by the release of `release.ts` only. */
  readonly entries = new Map<string, Entry>();

  constructor(private readonly engine: GwenPluginEngine) {}

  isReady(key: string): boolean {
    return this.entries.get(key)?.ready === true;
  }

  /** `entry` is set only when the asset is ready. */
  readyValue(key: string): { value: unknown } | undefined {
    const entry = this.entries.get(key);
    return entry?.ready === true ? { value: entry.value } : undefined;
  }

  /** One loader call per key: a second caller shares the promise. A rejection leaves no entry. */
  load(ref: AssetRef): Promise<unknown> {
    const existing = this.entries.get(ref.key);
    if (existing !== undefined) return existing.promise;
    const loader = this.loaderOf(ref.kind);
    const shared = pictures ? loader === undefined && ref.kind === "image" : false;
    const promise = this.invoke(ref, loader).then(
      (value) => {
        entry.value = value;
        if (this.entries.get(ref.key) !== entry) {
          this.free(entry);
          throw new GwenAssetsError(
            AssetsErrorCodes.LOAD_FAILED,
            `Load of ${ref.kind} "${ref.url}" was discarded: the engine stopped or the plugin was removed.`,
            { kind: ref.kind, url: ref.url },
          );
        }
        entry.ready = true;
        return value;
      },
      (error: unknown) => {
        if (this.entries.get(ref.key) === entry) this.entries.delete(ref.key);
        throw error;
      },
    );
    const entry: Entry = {
      ref,
      shared,
      promise,
      ready: false,
      value: undefined,
    };
    this.entries.set(ref.key, entry);
    return promise;
  }

  /**
   * Gives back the value of an entry that left the cache. The bitmap of a loader of the game is
   * closed. A shared picture is only forgotten, and not while another key holds its url.
   */
  free({ ref, shared, value }: Entry): void {
    if (!pictures || !shared) return close(ref.kind, value);
    for (const other of this.entries.values()) {
      if (other.shared && other.ref.url === ref.url) return;
    }
    pictures.free(this.engine, ref);
  }

  /** Empties the cache and frees every loaded value. Idempotent. */
  clear(): void {
    const entries = [...this.entries.values()];
    this.entries.clear();
    for (const entry of entries) if (entry.ready) this.free(entry);
  }

  /** Injected loader, else the last registered one of `kind`, else the default. `image` has no default. */
  private loaderOf(kind: AssetKind): Loader | undefined {
    const injected = loaderFor(this.loaders, kind);
    if (injected !== undefined) return injected;
    const last: { item?: AssetKindLoader } = {};
    this.registry.forEach((item) => {
      if (item.kind === kind) last.item = item;
    });
    const registered = last.item;
    if (registered !== undefined) return (url) => registered.load(url);
    return loaderFor(defaultLoaders, kind);
  }

  private async invoke(ref: AssetRef, loader: Loader | undefined): Promise<unknown> {
    try {
      if (loader !== undefined) return await loader(ref.url);
      if (pictures && ref.kind === "image") return await pictures.load(this.engine, ref);
    } catch (error) {
      throw wrapLoaderError(ref.kind, ref.url, error);
    }
    throw noLoader(ref.kind, ref.url);
  }
}

/** The one cache of an engine. `stop()` clears it through the dispose callback. */
export const cacheLocal = createEngineLocal<AssetCache>(
  (engine) => new AssetCache(engine),
  (cache) => cache.clear(),
);
