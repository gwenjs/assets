import { createEngineLocal, onCleanup } from "#gwen/core";
import type { GwenEngine } from "#gwen/core";
import type { IGwenScope } from "@gwenjs/schema";
import { cacheLocal, release } from "./cache.js";
import type { AssetsRelease } from "./types.js";

declare const __GWEN_ASSETS_RELEASE__: boolean | undefined;

/** The build feature `assetsRelease`. With no define it is on. */
export const RELEASE =
  typeof __GWEN_ASSETS_RELEASE__ !== "undefined" ? __GWEN_ASSETS_RELEASE__ : true;

/** The holds of one engine, by asset key. */
interface Holds {
  /** How many live or sleeping scene instances hold each key. */
  readonly counts: Map<string, number>;
  /** The scenes that held each key since it was loaded. `null`: held outside a scene, for ever. */
  readonly heldBy: Map<string, Set<string | null>>;
  /** The mode of each scene seen live, from its `options.assets`. */
  readonly modes: Map<string, AssetsRelease>;
}

const holdsLocal = createEngineLocal<Holds>(() => ({
  counts: new Map(),
  heldBy: new Map(),
  modes: new Map(),
}));

/** The scene of `scope` holds `key` until `scope` ends. No scene (`null`): `key` is never released. */
export function holdAsset(engine: GwenEngine, key: string, scope: IGwenScope | null): void {
  const { counts, heldBy } = holdsLocal.get(engine);
  const scene = scope?.scene ?? null;
  heldBy.set(key, (heldBy.get(key) ?? new Set()).add(scene));
  if (scope === null || scene === null) return;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  scope.onCleanup(() => counts.set(key, (counts.get(key) ?? 1) - 1));
}

/**
 * Releases, once a navigation is over, each cached key that no scene holds and that only
 * `release` scenes held (a `keep` scene pins it for the engine life). A scene's mode is read from
 * `options.assets` of its stack entry while it is live; `fallback` stands for a scene without it.
 * At the end of the navigation, not at the end of the scope: a rollback enters the old scene
 * again, with no preload, so its assets must still be there.
 */
export function watchRelease(engine: GwenEngine, fallback: AssetsRelease = "keep"): void {
  const { counts, heldBy, modes } = holdsLocal.get(engine);
  const sweep = (): void => {
    for (const entry of engine.tryInject("scenes")?.entries ?? []) {
      modes.set(entry.name, entry.options.assets ?? fallback);
    }
    const entries = cacheLocal.peek(engine)?.entries;
    for (const [key, scenes] of heldBy) {
      const entry = entries?.get(key);
      if (entry?.ready !== true || (counts.get(key) ?? 0) > 0) continue;
      if (![...scenes].every((scene) => scene !== null && modes.get(scene) === "release")) continue;
      heldBy.delete(key);
      entries?.delete(key);
      release(entry.kind, entry.value);
    }
  };
  onCleanup(engine.hooks.hook("scene:enter", sweep));
  onCleanup(engine.hooks.hook("scene:stack", sweep));
}
