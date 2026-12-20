import type { GwenEngine } from "#gwen/core";
import { defineScene, useScenes } from "#gwen/scene";
import type { SceneFactory } from "#gwen/scene";
import { createRealEngine, startScenes } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import type {
  AssetKind,
  AssetValue,
  GwenErrorPayload,
  GwenSceneNavigator,
  NavigationResult,
} from "@gwenjs/schema";
import type { AssetHandle, AssetLoaders } from "../../src/index.js";
import { createAssetsPlugin } from "../../src/index.js";

const handles: RealEngineHandle[] = [];
const emptyMenu = defineScene("menu", () => {});

/** What a scene test watches on one engine. */
export interface SceneRig {
  readonly engine: GwenEngine;
  /** Every `scene:preload:progress` value, in order. */
  readonly progress: number[];
  /** Every entry of `engine.errors`. */
  readonly errors: GwenErrorPayload[];
  /**
   * Registers `menu` (an empty scene named `menu` unless given) and `scenes`, enters `menu` with
   * `startScenes`, empties `progress`, and gives the navigator that game code gets from `useScenes()`.
   */
  start(scenes: readonly SceneFactory[], menu?: SceneFactory): Promise<GwenSceneNavigator>;
  /** `start([scene])`, then `useScenes().replace(scene)`: the navigation from the menu to `scene`. */
  enter(scene: SceneFactory): Promise<NavigationResult>;
  /** Runs `frames` frames of `1/60` s. */
  advance(frames: number): Promise<void>;
}

/**
 * A real WASM engine (light) with the scene plugin and, unless `loaders` is `false`, the assets
 * plugin. `release` is its module default for the scene assets.
 */
export async function openSceneRig(
  loaders: Partial<AssetLoaders> | false = {},
  release?: "keep" | "release",
): Promise<SceneRig> {
  const handle = await createRealEngine({ variant: "light", maxEntities: 64, scenes: true });
  handles.push(handle);
  const { engine } = handle;
  if (loaders !== false) {
    await engine.use(
      createAssetsPlugin(release === undefined ? { loaders } : { loaders, release }),
    );
  }
  const progress: number[] = [];
  const errors: GwenErrorPayload[] = [];
  engine.hooks.hook("scene:preload:progress", (payload) => {
    progress.push(payload.progress);
  });
  engine.errors.on((entry) => {
    errors.push(entry);
  });
  const start = async (scenes: readonly SceneFactory[], menu = emptyMenu) => {
    await startScenes(
      engine,
      (registry) => {
        for (const scene of [menu, ...scenes]) registry.register(scene);
      },
      menu.sceneName,
    );
    progress.length = 0;
    return engine.run(() => useScenes());
  };
  return {
    engine,
    progress,
    errors,
    start,
    enter: async (scene) => (await start([scene])).replace(scene.sceneName),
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
