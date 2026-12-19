import { afterEach, describe, expect, it } from "vitest";
import { defineActor, definePrefab, useActor } from "#gwen/actor";
import { defineScene, onEnter, onExit, useSystem } from "#gwen/scene";
import { defineSystem, onUpdate } from "#gwen/system";
import { defineAsset, GwenAssetsError, useAsset } from "../src/index.js";
import { deferred } from "./support/assets.js";
import { disposeRigs, openSceneRig } from "./support/scenes.js";

afterEach(disposeRigs);

/** Lets every promise continuation run (a macrotask, not a delay). */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** `{ code, composable }` of what `run` throws, or `null`. */
function thrownBy(run: () => void): { code: unknown; composable: unknown } | null {
  try {
    run();
    return null;
  } catch (error) {
    return error instanceof Error && "code" in error && "composable" in error
      ? { code: error.code, composable: error.composable }
      : { code: String(error), composable: undefined };
  }
}

describe("navigation to a scene that uses useAsset", () => {
  it.each([
    { assets: "zero", count: 0, progress: [0, 1], whileLoading: { current: "Game", ticks: 0 } },
    { assets: "one", count: 1, progress: [0, 1], whileLoading: { current: "menu", ticks: 2 } },
    { assets: "two", count: 2, progress: [0, 0.5, 1], whileLoading: { current: "menu", ticks: 2 } },
  ])(
    "$assets: the menu runs while loading, then menu onExit, then Game onEnter with every asset ready",
    async ({ count, progress, whileLoading }) => {
      const urls = ["/hero.json", "/map.json"].slice(0, count);
      const gates = new Map(urls.map((url) => [url, deferred<unknown>()]));
      const log: string[] = [];
      let ticks = 0;
      const counter = defineSystem("menu-counter", () => {
        onUpdate(() => {
          ticks += 1;
        });
      });
      const Menu = defineScene("menu", () => {
        useSystem(counter());
        onExit(() => {
          log.push("menu onExit");
        });
      });
      const Game = defineScene("Game", () => {
        const handles = urls.map((url) => useAsset(defineAsset("json", url)));
        onEnter(() => {
          log.push(
            `Game onEnter ${handles.map((handle) => JSON.stringify(handle.value)).join(" ")}`.trim(),
          );
        });
      });
      const rig = await openSceneRig({
        json: (url) => {
          log.push(`load ${url}`);
          return gates.get(url)?.promise ?? Promise.reject(new Error(`unexpected ${url}`));
        },
      });
      const nav = await rig.start([Game], Menu);
      const pending = nav.replace("Game");
      await settle();
      await rig.advance(2);
      expect({ current: nav.current, ticks }).toEqual(whileLoading);
      for (const [url, gate] of gates) gate.resolve({ url });
      expect(await pending).toEqual({ ok: true, scene: "Game", from: "menu" });
      expect(log).toEqual([
        ...urls.map((url) => `load ${url}`),
        "menu onExit",
        `Game onEnter ${urls.map((url) => JSON.stringify({ url })).join(" ")}`.trim(),
      ]);
      expect(rig.progress).toEqual(progress);
    },
  );

  it("a failed load on a re-entry of the same scene keeps the scene, twice", async () => {
    let calls = 0;
    const Level = defineScene("Level", () => {
      useAsset(defineAsset("json", `/level-${calls}.json`));
    });
    const rig = await openSceneRig({
      json: async (url) => {
        calls += 1;
        if (calls > 1)
          throw new GwenAssetsError("ASSETS:LOAD_FAILED", "down", { kind: "json", url });
        return { calls };
      },
    });
    const nav = await rig.start([], Level);
    for (const attempt of [1, 2]) {
      const outcome = await nav.replace("Level").then(
        () => "resolved",
        (error: unknown) => error,
      );
      expect(outcome, `attempt ${attempt}`).toMatchObject({
        code: "CORE:SCENE_PRELOAD_FAILED",
        cause: { code: "ASSETS:LOAD_FAILED" },
      });
      expect(nav.current, `attempt ${attempt}`).toBe("Level");
    }
  });

  it("useAsset in onEnter, an actor factory or an engine-level system throws CORE:OUTSIDE_SCENE_CONTEXT naming useAsset", async () => {
    const seen = new Map<string, ReturnType<typeof thrownBy>>();
    const use = (where: string) => () => {
      seen.set(
        where,
        thrownBy(() => useAsset(defineAsset("json", `/${where}.json`))),
      );
    };
    const Hero = defineActor("hero", definePrefab([]), use("actor factory"));
    const engineSystem = defineSystem("engine-level", use("engine-level system"));
    const Game = defineScene("game", () => {
      const hero = useActor(Hero);
      onEnter(() => {
        use("onEnter")();
        hero.spawn();
      });
    });
    const rig = await openSceneRig({ json: async () => 1 });
    await rig.engine.use(engineSystem());
    await rig.enter(Game);
    const outside = { code: "CORE:OUTSIDE_SCENE_CONTEXT", composable: "useAsset" };
    expect(Object.fromEntries(seen)).toEqual({
      "engine-level system": outside,
      onEnter: outside,
      "actor factory": outside,
    });
  });
});
