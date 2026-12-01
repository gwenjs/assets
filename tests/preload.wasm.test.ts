import { afterEach, describe, expect, it, vi } from "vitest";
import { defineScene, onEnter } from "@gwenjs/core/scene";
import type { AssetHandle } from "../src/index.js";
import { createAssetsPlugin, defineAsset, useAsset } from "../src/index.js";
import { FakeBitmap, releaseAll, startServer } from "./support/assets.js";
import { disposeRigs, look, openSceneRig } from "./support/scenes.js";

afterEach(async () => {
  await disposeRigs();
  await releaseAll();
});

/** The rejection of `promise`, so that a resolve fails an assertion instead of throwing. */
async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  const outcome = await promise.then(
    () => ({ resolved: true as const }),
    (error: unknown) => ({ resolved: false as const, error }),
  );
  expect(outcome.resolved, "send() rejects").toBe(false);
  return outcome.resolved ? undefined : outcome.error;
}

describe("scene preload on a real WASM engine", () => {
  it("document is undefined and the default json loader reads from a local node:http server", async () => {
    expect(typeof document).toBe("undefined");
    const origin = await startServer({
      "/level.json": { status: 200, body: JSON.stringify({ name: "one" }) },
    });
    const ref = defineAsset("json", `${origin}/level.json`);
    const seen: unknown[] = [];
    const scene = defineScene("game", () => {
      const handle = useAsset(ref);
      onEnter(() => {
        seen.push(look(handle));
      });
    });
    const rig = await openSceneRig();
    await rig.routerFor(scene).send("GO");
    expect(seen).toEqual([{ ready: true, value: { name: "one" } }]);
  });

  it("entities of the current scene survive a 404 preload", async () => {
    const origin = await startServer({});
    const scene = defineScene("game", () => {
      useAsset(defineAsset("json", `${origin}/gone.json`));
    });
    const rig = await openSceneRig();
    const entities = rig.engine.run(() => [
      rig.engine.createEntity(),
      rig.engine.createEntity(),
      rig.engine.createEntity(),
    ]);
    const nav = rig.routerFor(scene);
    await rejectionOf(nav.send("GO"));
    await rig.advance(2);
    expect(entities.map((id) => rig.engine.isAlive(id))).toEqual([true, true, true]);
    expect(nav.current).toBe("menu");
  });

  it("stop() closes the bitmaps a scene preload cached", async () => {
    const bitmap = new FakeBitmap();
    const ref = defineAsset("image", "/a.png");
    const handles: AssetHandle<"image">[] = [];
    const scene = defineScene("game", () => {
      handles.push(useAsset(ref));
    });
    const rig = await openSceneRig({ image: async () => bitmap });
    await rig.routerFor(scene).send("GO");
    expect(rig.engine.run(() => handles[0]?.ready)).toBe(true);
    expect(bitmap.closed).toBe(0);
    await rig.engine.stop();
    expect(rig.engine.run(() => handles[0]?.ready)).toBe(false);
    expect(() => rig.engine.run(() => handles[0]?.value)).toThrowError(
      expect.objectContaining({ code: "ASSETS:NOT_LOADED", kind: "image", url: "/a.png" }),
    );
    expect(bitmap.closed).toBe(1);
  });

  it("unuse clears the cache, so a plugin installed again reports the handle not ready", async () => {
    const json = vi.fn(async () => ({ n: 1 }));
    const handles: AssetHandle<"json">[] = [];
    const scene = defineScene("game", () => {
      handles.push(useAsset(defineAsset("json", "/a.json")));
    });
    const rig = await openSceneRig({ json });
    await rig.routerFor(scene).send("GO");
    expect(rig.engine.run(() => handles[0]?.ready)).toBe(true);
    await rig.engine.unuse("@gwenjs/assets");
    expect(rig.engine.run(() => handles[0]?.ready)).toBe(false);
    await rig.engine.use(createAssetsPlugin({ loaders: { json } }));
    expect(rig.engine.run(() => handles[0]?.ready)).toBe(false);
    expect(json).toHaveBeenCalledTimes(1);
  });
});
