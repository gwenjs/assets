import { afterEach, describe, expect, it } from "vitest";
import { defineScene, onEnter } from "#gwen/scene";
import type { SceneFactory } from "#gwen/scene";
import type { GwenSceneOptions } from "@gwenjs/schema";
import { defineAsset, preloadAsset, useAsset } from "../src/index.js";
import { FakeBitmap } from "./support/assets.js";
import { disposeRigs, look, openSceneRig, type SceneRig } from "./support/scenes.js";

afterEach(disposeRigs);

/** An image loader that makes a new bitmap on each call. `fail` URLs reject. */
function bitmaps(fail: readonly string[] = []) {
  const made = new Map<string, FakeBitmap[]>();
  return {
    image: async (url: string): Promise<ImageBitmap> => {
      if (fail.includes(url)) throw new Error(`no ${url}`);
      const bitmap = new FakeBitmap();
      made.set(url, [...(made.get(url) ?? []), bitmap]);
      return bitmap;
    },
    /** The loader calls of `url`, and the `close()` count of each bitmap it made. */
    of: (url: string) => ({
      loads: made.get(url)?.length ?? 0,
      closed: (made.get(url) ?? []).map((bitmap) => bitmap.closed),
    }),
  };
}

/** A scene that uses one image asset per URL. */
function level(name: string, urls: readonly string[], options?: GwenSceneOptions): SceneFactory {
  return defineScene(
    name,
    () => {
      for (const url of urls) useAsset(defineAsset("image", url));
    },
    options,
  );
}

/** True while the engine's cache holds the image `url`. */
function cached(rig: SceneRig, url: string): boolean {
  return rig.engine.inject("assets").has(defineAsset("image", url));
}

const RELEASE: GwenSceneOptions = { assets: "release" };
const OUTCOMES = [() => "resolved", () => "rejected"] as const;

describe('scene option assets: "release"', () => {
  it.each([
    { assets: "zero", urls: [] },
    { assets: "one", urls: ["/t1.png"] },
    { assets: "two", urls: ["/t1.png", "/t1b.png"] },
  ])(
    "$assets: leaving the only scene that used them releases each once; each re-entry loads them again",
    async ({ urls }) => {
      const loader = bitmaps();
      const rig = await openSceneRig({ image: loader.image });
      const nav = await rig.start([level("L2", ["/t2.png"], RELEASE)], level("L1", urls, RELEASE));
      await nav.replace("L2");
      const left = urls.map((url) => ({ ...loader.of(url), cached: cached(rig, url) }));
      await nav.replace("L1");
      await nav.replace("L2");
      await nav.replace("L1");
      expect({ left, third: urls.map(loader.of), t2: loader.of("/t2.png") }).toEqual({
        left: urls.map(() => ({ loads: 1, closed: [1], cached: false })),
        third: urls.map(() => ({ loads: 3, closed: [1, 1, 0] })),
        t2: { loads: 2, closed: [1, 1] },
      });
    },
  );

  it("an asset two live scenes hold stays until the last one leaves (2 -> 1 -> 0)", async () => {
    const loader = bitmaps();
    const rig = await openSceneRig({ image: loader.image });
    const scenes = [level("B", ["/x.png"], RELEASE), level("C", [], RELEASE)];
    const nav = await rig.start(scenes, level("A", ["/x.png"], RELEASE));
    await nav.replace("B");
    const shared = loader.of("/x.png");
    await nav.replace("C");
    expect({ shared, last: loader.of("/x.png") }).toEqual({
      shared: { loads: 1, closed: [0] },
      last: { loads: 1, closed: [1] },
    });
  });

  it("a keepAlive scene asleep holds its asset; leaving it for good releases it", async () => {
    const loader = bitmaps();
    const rig = await openSceneRig({ image: loader.image });
    const scenes = [level("B", [], RELEASE), level("C", [], RELEASE)];
    const nav = await rig.start(
      scenes,
      level("A", ["/x.png"], { keepAlive: true, assets: "release" }),
    );
    await nav.push("B");
    const asleep = { ...loader.of("/x.png"), cached: cached(rig, "/x.png") };
    await nav.back();
    const woken = loader.of("/x.png");
    await nav.replace("C");
    expect({ asleep, woken, gone: loader.of("/x.png") }).toEqual({
      asleep: { loads: 1, closed: [0], cached: true },
      woken: { loads: 1, closed: [0] },
      gone: { loads: 1, closed: [1] },
    });
  });

  it("Level 2 fails to load: the rollback keeps tileset 1 (no release, no reload) until Level 1 is left", async () => {
    const loader = bitmaps(["/t2.png"]);
    const rig = await openSceneRig({ image: loader.image });
    const scenes = [level("L2", ["/t2.png"], RELEASE), level("L3", [], RELEASE)];
    const nav = await rig.start(scenes, level("L1", ["/t1.png"], RELEASE));
    const failed = await nav.replace("L2").then(...OUTCOMES);
    const rolledBack = { failed, current: nav.current, t1: loader.of("/t1.png") };
    await nav.replace("L3");
    expect({ rolledBack, left: loader.of("/t1.png") }).toEqual({
      rolledBack: { failed: "rejected", current: "L1", t1: { loads: 1, closed: [0] } },
      left: { loads: 1, closed: [1] },
    });
  });

  it("a same-scene re-entry that fails its preload rolls back with the asset cached and not reloaded", async () => {
    const loader = bitmaps();
    const seen: unknown[] = [];
    let preloads = 0;
    const L1 = defineScene(
      "L1",
      () => {
        const handle = useAsset(defineAsset("image", "/t1.png"));
        onEnter(() => {
          seen.push(look(handle).ready);
        });
      },
      {
        assets: "release",
        preload: () => {
          preloads += 1;
          if (preloads === 2) throw new Error("level data");
        },
      },
    );
    const rig = await openSceneRig({ image: loader.image });
    const nav = await rig.start([level("L2", [], RELEASE)], L1);
    const failed = await nav.replace("L1").then(...OUTCOMES);
    const rolledBack = { failed, seen: [...seen], t1: loader.of("/t1.png") };
    await nav.replace("L2");
    expect({ rolledBack, left: loader.of("/t1.png") }).toEqual({
      rolledBack: { failed: "rejected", seen: [true, true], t1: { loads: 1, closed: [0] } },
      left: { loads: 1, closed: [1] },
    });
  });

  it("keep scene that left, then release scene ends: the keep scene pinned the asset (1 load on the next entry)", async () => {
    const loader = bitmaps();
    const rig = await openSceneRig({ image: loader.image });
    const scenes = [level("B", ["/x.png"], RELEASE), level("C", [], RELEASE)];
    const nav = await rig.start(scenes, level("A", ["/x.png"], { assets: "keep" }));
    await nav.replace("B");
    await nav.replace("C");
    await nav.replace("B");
    expect(loader.of("/x.png")).toEqual({ loads: 1, closed: [0] });
  });

  it.each([10, 11])(
    "keep (default): %i round trips load each asset once and release nothing",
    async (trips) => {
      const loader = bitmaps();
      const rig = await openSceneRig({ image: loader.image });
      const nav = await rig.start([level("B", ["/y.png"])], level("A", ["/x.png"]));
      for (let trip = 0; trip < trips; trip += 1) {
        await nav.replace("B");
        await nav.replace("A");
      }
      expect([loader.of("/x.png"), loader.of("/y.png"), cached(rig, "/y.png")]).toEqual([
        { loads: 1, closed: [0] },
        { loads: 1, closed: [0] },
        true,
      ]);
    },
  );

  it("an asset preloadAsset loaded outside a scene is never released by the option", async () => {
    const loader = bitmaps();
    const rig = await openSceneRig({ image: loader.image });
    await preloadAsset(rig.engine, defineAsset("image", "/x.png"));
    const nav = await rig.start([level("B", [], RELEASE)], level("A", ["/x.png"], RELEASE));
    await nav.replace("B");
    expect({ ...loader.of("/x.png"), cached: cached(rig, "/x.png") }).toEqual({
      loads: 1,
      closed: [0],
      cached: true,
    });
  });

  it("two engines count apart: a release on one keeps the other; stop() clears each cache", async () => {
    const [one, two] = [bitmaps(), bitmaps()];
    const rigs = [
      await openSceneRig({ image: one.image }),
      await openSceneRig({ image: two.image }),
    ];
    const navs = [];
    for (const rig of rigs) {
      navs.push(await rig.start([level("B", [], RELEASE)], level("A", ["/x.png"], RELEASE)));
    }
    await navs[0]?.replace("B");
    const apart = { one: one.of("/x.png"), two: two.of("/x.png") };
    await rigs[1]?.engine.stop();
    expect({ apart, stopped: two.of("/x.png") }).toEqual({
      apart: { one: { loads: 1, closed: [1] }, two: { loads: 1, closed: [0] } },
      stopped: { loads: 1, closed: [1] },
    });
  });
});

describe("module default of the assets release", () => {
  it.each([
    { scene: "no option", options: undefined, closed: [1] },
    { scene: 'assets: "keep"', options: { assets: "keep" } as const, closed: [0] },
  ])(
    'release: "release" and a scene with $scene: the scene option wins',
    async ({ options, closed }) => {
      const loader = bitmaps();
      const rig = await openSceneRig({ image: loader.image }, "release");
      const nav = await rig.start([level("B", [])], level("A", ["/x.png"], options));
      await nav.replace("B");
      expect(loader.of("/x.png")).toEqual({ loads: 1, closed });
    },
  );
});
