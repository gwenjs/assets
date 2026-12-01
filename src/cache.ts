import { createEngineLocal } from "@gwenjs/core";
import type { AssetKind, AssetRef } from "@gwenjs/schema";
import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import { loaderFor, noLoader, wrapLoaderError } from "./loaders.js";
import type { AssetLoaders } from "./types.js";

interface Entry {
  readonly kind: AssetKind;
  readonly promise: Promise<unknown>;
  ready: boolean;
  value: unknown;
}

/** Closes an `ImageBitmap`. An `HTMLImageElement` from a custom loader has no `close`: nothing to do. */
function release(kind: AssetKind, value: unknown): void {
  if (kind !== "image" || typeof value !== "object" || value === null) return;
  if ("close" in value && typeof value.close === "function") value.close();
}

/** The loaded assets of one engine, and the loaders that fill them. */
export class AssetCache {
  loaders: Partial<AssetLoaders> = {};
  private readonly entries = new Map<string, Entry>();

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
    const promise = this.invoke(ref).then(
      (value) => {
        if (this.entries.get(ref.key) !== entry) {
          release(ref.kind, value);
          throw new GwenAssetsError(
            AssetsErrorCodes.LOAD_FAILED,
            `Load of ${ref.kind} "${ref.url}" was discarded: the engine stopped or the plugin was removed.`,
            { kind: ref.kind, url: ref.url },
          );
        }
        entry.ready = true;
        entry.value = value;
        return value;
      },
      (error: unknown) => {
        if (this.entries.get(ref.key) === entry) this.entries.delete(ref.key);
        throw error;
      },
    );
    const entry: Entry = { kind: ref.kind, promise, ready: false, value: undefined };
    this.entries.set(ref.key, entry);
    return promise;
  }

  /** Empties the cache and closes every cached image bitmap. Idempotent. */
  clear(): void {
    const entries = [...this.entries.values()];
    this.entries.clear();
    for (const entry of entries) if (entry.ready) release(entry.kind, entry.value);
  }

  private async invoke(ref: AssetRef): Promise<unknown> {
    const loader = loaderFor(this.loaders, ref.kind);
    if (loader === undefined) throw noLoader(ref.kind, ref.url);
    try {
      return await loader(ref.url);
    } catch (error) {
      throw wrapLoaderError(ref.kind, ref.url, error);
    }
  }
}

/** The one cache of an engine. `stop()` clears it through the dispose callback. */
export const cacheLocal = createEngineLocal<AssetCache>(
  () => new AssetCache(),
  (cache) => cache.clear(),
);
