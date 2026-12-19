import { afterEach, describe, expect, it, vi } from "vitest";
import { defineScene, onEnter } from "#gwen/scene";
import type { AssetKind, AssetRef } from "@gwenjs/schema";
import type { AssetHandle } from "../src/index.js";
import { defineAsset, useAsset } from "../src/index.js";
import { deferred, FakeBitmap, SilentAudioBuffer } from "./support/assets.js";
import { disposeRigs, look, openSceneRig } from "./support/scenes.js";

afterEach(disposeRigs);

/** A scene that calls `useAsset(ref)`; `handles()` are the handles its factory runs made, each run on its own engine. */
function sceneUsing(name: string, ...refs: AssetRef<AssetKind>[]) {
  const made: AssetHandle<AssetKind>[] = [];
  const entered: boolean[][] = [];
  const scene = defineScene(name, () => {
    const mine = refs.map((ref) => useAsset(ref));
    made.push(...mine);
    onEnter(() => {
      entered.push(mine.map((handle) => handle.ready));
    });
  });
  return { scene, handles: () => made, entered };
}

/** Lets every promise continuation run (a macrotask, not a delay). */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

describe("useAsset", () => {
  it("image, audio and json handles are ready in onEnter with no user loading code", async () => {
    const bitmap = new FakeBitmap();
    const audio = new SilentAudioBuffer();
    const body = { level: 1 };
    const refs = [
      defineAsset("image", "/a.png"),
      defineAsset("audio", "/a.ogg"),
      defineAsset("json", "/a.json"),
    ] as const;
    const values: unknown[] = [];
    const scene = defineScene("game", () => {
      const handles = [useAsset(refs[0]), useAsset(refs[1]), useAsset(refs[2])] as const;
      onEnter(() => {
        values.push(...handles.map(look));
      });
    });
    const rig = await openSceneRig({
      image: async () => bitmap,
      audio: async () => audio,
      json: async () => body,
    });
    await rig.enter(scene);
    expect(values).toEqual([
      { ready: true, value: bitmap },
      { ready: true, value: audio },
      { ready: true, value: body },
    ]);
  });

  it("progress goes from 0 to 1 and is not 1 before every asset settles", async () => {
    const gates = [deferred<unknown>(), deferred<unknown>(), deferred<unknown>()];
    const refs = [
      defineAsset("json", "/1.json"),
      defineAsset("json", "/2.json"),
      defineAsset("json", "/3.json"),
    ];
    const scene = sceneUsing("game", ...refs);
    const rig = await openSceneRig({
      json: (url) => {
        const index = refs.findIndex((ref) => ref.url === url);
        return gates[index]?.promise ?? Promise.reject(new Error(`unexpected ${url}`));
      },
    });
    const pending = rig.enter(scene.scene);
    try {
      await settle();
      expect(rig.progress).toEqual([0]);
      gates[0]?.resolve(1);
      await settle();
      gates[1]?.resolve(2);
      await settle();
      expect(rig.progress).toEqual([0, 1 / 3, 2 / 3]);
    } finally {
      for (const [index, gate] of gates.entries()) gate.resolve(index + 1);
      await pending;
    }
    expect(rig.progress).toEqual([0, 1 / 3, 2 / 3, 1]);
  });

  it("the same ref in two scenes gives one loader call per engine", async () => {
    const ref = defineAsset("json", "/shared.json");
    const json = vi.fn(async () => ({ shared: true }));
    const first = sceneUsing("first", ref);
    const second = sceneUsing("second", ref);
    const rig = await openSceneRig({ json });
    const nav = await rig.start([first.scene, second.scene]);
    await nav.replace("first");
    await nav.replace("second");
    expect(first.entered).toEqual([[true]]);
    expect(second.entered).toEqual([[true]]);
    expect(json).toHaveBeenCalledTimes(1);
    expect(rig.progress).toEqual([0, 1, 0, 1]);
  });

  it("two engines with the same scene definition load once each and hold different values", async () => {
    const ref = defineAsset("json", "/a.json");
    const json = vi.fn(async () => ({ fresh: Symbol("per load") }));
    const used = sceneUsing("game", ref);
    const [one, two] = [await openSceneRig({ json }), await openSceneRig({ json })];
    await one.enter(used.scene);
    await two.enter(used.scene);
    const [handle] = used.handles();
    expect(json).toHaveBeenCalledTimes(2);
    expect(used.entered).toEqual([[true], [true]]);
    const mine = one.engine.run(() => handle?.value);
    const theirs = two.engine.run(() => handle?.value);
    expect(mine).not.toBe(theirs);
    expect(one.engine.run(() => handle?.value)).toBe(mine);
  });

  it("value before preload throws ASSETS:NOT_LOADED and the same handle reads the value after", async () => {
    const ref = defineAsset("json", "/a.json");
    const used = sceneUsing("game", ref);
    const gate = deferred<unknown>();
    const rig = await openSceneRig({ json: () => gate.promise });
    const pending = rig.enter(used.scene);
    await settle();
    const [handle] = used.handles();
    expect(rig.engine.run(() => handle?.ready)).toBe(false);
    expect(() => rig.engine.run(() => handle?.value)).toThrowError(
      expect.objectContaining({ code: "ASSETS:NOT_LOADED", kind: "json", url: "/a.json" }),
    );
    gate.resolve({ ok: true });
    await pending;
    expect(rig.engine.run(() => handle?.ready)).toBe(true);
    expect(rig.engine.run(() => handle?.value)).toEqual({ ok: true });
  });

  it("the same ref twice in one scene gives two handles over one entry and one progress task", async () => {
    const ref = defineAsset("json", "/a.json");
    const json = vi.fn(async () => ({ once: true }));
    const used = sceneUsing("game", ref, ref);
    const rig = await openSceneRig({ json });
    await rig.enter(used.scene);
    const [a, b] = used.handles();
    expect(a === b).toBe(false);
    expect(rig.engine.run(() => [a?.ready, b?.ready])).toEqual([true, true]);
    expect(rig.engine.run(() => [a?.value, b?.value])).toEqual([{ once: true }, { once: true }]);
    expect(rig.engine.run(() => a?.value)).toBe(rig.engine.run(() => b?.value));
    expect(json).toHaveBeenCalledTimes(1);
    expect(rig.progress).toEqual([0, 1]);
  });

  it("value with no engine current throws CORE:OUTSIDE_ENGINE_CONTEXT naming AssetHandle.value", async () => {
    const used = sceneUsing("game", defineAsset("json", "/a.json"));
    const rig = await openSceneRig({ json: async () => 1 });
    await rig.enter(used.scene);
    const [handle] = used.handles();
    expect(rig.engine.run(() => handle?.ready)).toBe(true);
    expect(() => handle?.value).toThrowError(
      expect.objectContaining({
        code: "CORE:OUTSIDE_ENGINE_CONTEXT",
        composable: "AssetHandle.value",
      }),
    );
  });

  it("ready is false with no engine current", async () => {
    const used = sceneUsing("game", defineAsset("json", "/a.json"));
    const rig = await openSceneRig({ json: async () => 1 });
    await rig.enter(used.scene);
    const [handle] = used.handles();
    expect(rig.engine.run(() => handle?.ready)).toBe(true);
    expect(handle?.ready).toBe(false);
  });

  it("useAsset outside a scene factory throws CORE:OUTSIDE_SCENE_CONTEXT naming useAsset", () => {
    expect(() => useAsset(defineAsset("json", "/a.json"))).toThrowError(
      expect.objectContaining({ code: "CORE:OUTSIDE_SCENE_CONTEXT", composable: "useAsset" }),
    );
  });
});
