import type { GwenEngine } from "@gwenjs/core";
import { defineScene, defineSceneRouter, useSceneRouter } from "@gwenjs/core/scene";
import type { SceneInput } from "@gwenjs/core/scene";
import { createRealEngine } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import type { AssetKind, AssetValue, GwenErrorPayload } from "@gwenjs/schema";
import type { AssetHandle, AssetLoaders } from "../../src/index.js";
import { createAssetsPlugin } from "../../src/index.js";

const handles: RealEngineHandle[] = [];
const emptyMenu = defineScene("menu", () => {});

/** The router of a two-state machine: `menu` goes to `game` on `GO`. */
export interface Nav {
  send(event: "GO"): Promise<void>;
  readonly current: string;
}

/** What a scene test watches on one engine. */
export interface SceneRig {
  readonly engine: GwenEngine;
  /** Every `scene:preload:progress` value, in order. */
  readonly progress: number[];
  /** Every entry of `engine.errors`. */
  readonly errors: GwenErrorPayload[];
  /** The router `menu -> game -> next`: each `send("GO")` starts the preload of the next scene. */
  routerFor(game: SceneInput, next?: SceneInput, menu?: SceneInput): Nav;
  /** Runs `frames` frames of `1/60` s. */
  advance(frames: number): Promise<void>;
}

/** A real WASM engine (light) with the scene plugin and, unless `loaders` is `false`, the assets plugin. */
export async function openSceneRig(loaders: Partial<AssetLoaders> | false = {}): Promise<SceneRig> {
  const handle = await createRealEngine({ variant: "light", maxEntities: 64, scenes: true });
  handles.push(handle);
  const { engine } = handle;
  if (loaders !== false) await engine.use(createAssetsPlugin({ loaders }));
  const progress: number[] = [];
  const errors: GwenErrorPayload[] = [];
  engine.hooks.hook("scene:preload:progress", (payload) => {
    progress.push(payload.progress);
  });
  engine.errors.on((entry) => {
    errors.push(entry);
  });
  return {
    engine,
    progress,
    errors,
    routerFor(game, next, menu) {
      const router = defineSceneRouter({
        initial: "menu",
        routes: {
          menu: { scene: menu ?? emptyMenu, on: { GO: "game" } },
          game: { scene: game, on: { GO: "next" } },
          next: { scene: next ?? emptyMenu, on: {} },
        },
      });
      return engine.run(() => useSceneRouter(router));
    },
    advance: (frames) => handle.advance(frames, 1 / 60),
  };
}

/**
 * Disposes every engine opened since the last call, one after the other. Run it in `afterEach`.
 * Never in parallel: the engine slot is one global stack, and two `stop()` calls that overlap
 * leave an engine current, which falsifies every later "no engine current" assertion.
 */
export async function disposeRigs(): Promise<void> {
  for (const handle of handles.splice(0)) await handle.dispose();
}

/**
 * What a handle shows now. `value` is read only once `ready` is true, so a handle that is not
 * ready fails the caller's assertion instead of throwing `ASSETS:NOT_LOADED` first.
 */
export function look<K extends AssetKind>(
  handle: AssetHandle<K>,
): { ready: boolean; value: AssetValue<K> | undefined } {
  return { ready: handle.ready, value: handle.ready ? handle.value : undefined };
}
