import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssetLoaders } from "../src/index.js";
import { createAssetsPlugin, defineAsset, GwenAssetsError, preloadAsset } from "../src/index.js";
import {
  deferred,
  FakeBitmap,
  loaded,
  openAssetsEngine,
  openEngine,
  releaseAll,
} from "./support/assets.js";

afterEach(async () => {
  await releaseAll();
});

describe("per-engine cache", () => {
  it("the same key is loaded once per engine", async () => {
    const value = { once: true };
    const json = vi.fn(async () => value);
    const engine = await openAssetsEngine({ json });
    const ref = defineAsset("json", "/a.json");
    const [first, second] = await Promise.all([loaded(engine, ref), loaded(engine, ref)]);
    const third = await loaded(engine, defineAsset("json", "/a.json"));
    expect([first, second, third]).toEqual([value, value, value]);
    expect(first).toBe(third);
    expect(json).toHaveBeenCalledTimes(1);
  });

  it("has is false and get throws NOT_LOADED while the load runs, then the value is ready", async () => {
    const gate = deferred<unknown>();
    const engine = await openAssetsEngine({ json: () => gate.promise });
    const service = engine.inject("assets");
    const ref = defineAsset("json", "/a.json");
    const pending = preloadAsset(engine, ref);
    expect(service.has(ref)).toBe(false);
    expect(() => service.get(ref)).toThrowError(
      expect.objectContaining({ code: "ASSETS:NOT_LOADED", kind: "json", url: "/a.json" }),
    );
    gate.resolve({ ready: 1 });
    await expect(pending).resolves.toEqual({ ready: 1 });
    expect(service.has(ref)).toBe(true);
    expect(service.get(ref)).toEqual({ ready: 1 });
  });

  it("two engines do not share entries or values", async () => {
    const json = vi.fn(async () => ({ fresh: Symbol("per call") }));
    const [one, two] = [await openAssetsEngine({ json }), await openAssetsEngine({ json })];
    const ref = defineAsset("json", "/a.json");
    const mine = await loaded(one, ref);
    expect(two.inject("assets").has(ref)).toBe(false);
    const theirs = await loaded(two, ref);
    expect(json).toHaveBeenCalledTimes(2);
    expect(theirs).not.toBe(mine);
    expect(one.inject("assets").get(ref)).toBe(mine);
    expect(two.inject("assets").get(ref)).toBe(theirs);
  });

  it("two engines that share one plugin object keep separate caches", async () => {
    const json = vi.fn(async () => ({}));
    const plugin = createAssetsPlugin({ loaders: { json } });
    const [one, two] = [await openEngine(), await openEngine()];
    await one.use(plugin);
    await two.use(plugin);
    const ref = defineAsset("json", "/a.json");
    await loaded(one, ref);
    expect(two.inject("assets").has(ref)).toBe(false);
    await loaded(two, ref);
    expect(json).toHaveBeenCalledTimes(2);
  });

  it("a rejected load is removed and the next load retries", async () => {
    let attempt = 0;
    const json = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new TypeError("offline");
      return { attempt };
    });
    const engine = await openAssetsEngine({ json });
    const ref = defineAsset("json", "/a.json");
    const calls = await Promise.allSettled([preloadAsset(engine, ref), preloadAsset(engine, ref)]);
    expect(calls.map((call) => call.status)).toEqual(["rejected", "rejected"]);
    expect(json).toHaveBeenCalledTimes(1);
    expect(engine.inject("assets").has(ref)).toBe(false);
    await expect(preloadAsset(engine, ref)).resolves.toEqual({ attempt: 2 });
    expect(json).toHaveBeenCalledTimes(2);
  });

  it("a failed load leaves the entries that loaded in place", async () => {
    const json = vi.fn(async (url: string) => {
      if (url === "/bad.json") throw new TypeError("offline");
      return { url };
    });
    const engine = await openAssetsEngine({ json });
    const good = defineAsset("json", "/good.json");
    await loaded(engine, good);
    await expect(preloadAsset(engine, defineAsset("json", "/bad.json"))).rejects.toBeInstanceOf(
      GwenAssetsError,
    );
    expect(engine.inject("assets").has(good)).toBe(true);
    await loaded(engine, good);
    expect(json).toHaveBeenCalledTimes(2);
  });

  it("1000 distinct keys give 1000 loader calls and every entry stays ready", async () => {
    const json = vi.fn(async (url: string) => ({ url }));
    const engine = await openAssetsEngine({ json });
    const refs = Array.from({ length: 1000 }, (_, index) =>
      defineAsset("json", `/n/${index}.json`),
    );
    const values = await Promise.all(refs.map((ref) => loaded(engine, ref)));
    expect(json).toHaveBeenCalledTimes(1000);
    expect(values[999]).toEqual({ url: "/n/999.json" });
    const service = engine.inject("assets");
    expect(refs.every((ref) => service.has(ref))).toBe(true);
  });

  it("a second use of the plugin keeps one cache and the loaded entries", async () => {
    const json = vi.fn(async () => ({}));
    const engine = await openAssetsEngine({ json });
    const ref = defineAsset("json", "/a.json");
    await loaded(engine, ref);
    await engine.use(createAssetsPlugin({ loaders: { json } }));
    expect(engine.inject("assets").has(ref)).toBe(true);
    await loaded(engine, ref);
    expect(json).toHaveBeenCalledTimes(1);
  });

  it("preloadAsset on an engine without the plugin rejects CORE:PLUGIN_NOT_FOUND", async () => {
    const engine = await openEngine();
    await expect(preloadAsset(engine, defineAsset("json", "/a.json"))).rejects.toMatchObject({
      code: "CORE:PLUGIN_NOT_FOUND",
    });
  });

  it("preloadAsset after unuse or stop rejects CORE:PLUGIN_NOT_FOUND and creates no entry", async () => {
    const json = vi.fn(async () => ({}));
    const engine = await openAssetsEngine({ json });
    const ref = defineAsset("json", "/a.json");
    await engine.unuse("@gwenjs/assets");
    await expect(preloadAsset(engine, ref)).rejects.toMatchObject({
      code: "CORE:PLUGIN_NOT_FOUND",
    });
    await engine.stop();
    await expect(preloadAsset(engine, ref)).rejects.toMatchObject({
      code: "CORE:PLUGIN_NOT_FOUND",
    });
    expect(json).not.toHaveBeenCalled();
  });
});

describe("cache teardown", () => {
  function bitmaps(): { loaders: Partial<AssetLoaders>; made: FakeBitmap[] } {
    const made: FakeBitmap[] = [];
    return {
      made,
      loaders: {
        image: async () => {
          const bitmap = new FakeBitmap();
          made.push(bitmap);
          return bitmap;
        },
      },
    };
  }

  it("stop() clears the cache and closes every ImageBitmap once", async () => {
    const { loaders, made } = bitmaps();
    const engine = await openAssetsEngine(loaders);
    const service = engine.inject("assets");
    const refs = [defineAsset("image", "/a.png"), defineAsset("image", "/b.png")];
    await Promise.all(refs.map((ref) => loaded(engine, ref)));
    expect(made.map((bitmap) => bitmap.closed)).toEqual([0, 0]);
    await engine.stop();
    expect(refs.map((ref) => service.has(ref))).toEqual([false, false]);
    expect(made.map((bitmap) => bitmap.closed)).toEqual([1, 1]);
  });

  it("unuse clears the cache and closes ImageBitmaps too, and a new plugin loads again", async () => {
    const { loaders, made } = bitmaps();
    const engine = await openAssetsEngine(loaders);
    const ref = defineAsset("image", "/a.png");
    await loaded(engine, ref);
    await engine.unuse("@gwenjs/assets");
    expect(made.map((bitmap) => bitmap.closed)).toEqual([1]);
    await engine.use(createAssetsPlugin({ loaders }));
    expect(engine.inject("assets").has(ref)).toBe(false);
    await loaded(engine, ref);
    expect(made).toHaveLength(2);
  });

  it("unuse then stop closes a bitmap once", async () => {
    const { loaders, made } = bitmaps();
    const engine = await openAssetsEngine(loaders);
    await loaded(engine, defineAsset("image", "/a.png"));
    await engine.unuse("@gwenjs/assets");
    await engine.stop();
    expect(made.map((bitmap) => bitmap.closed)).toEqual([1]);
  });

  it("stop() closes image values only", async () => {
    const closable = { close: vi.fn() };
    const engine = await openAssetsEngine({ json: async () => closable });
    await loaded(engine, defineAsset("json", "/a.json"));
    await engine.stop();
    expect(closable.close).not.toHaveBeenCalled();
  });

  it("stop() closes the other bitmaps when one image value has no close method", async () => {
    const bitmap = new FakeBitmap();
    const engine = await openAssetsEngine({
      image: async (url) => (url === "/plain.png" ? Object.create(null) : bitmap),
    });
    await loaded(engine, defineAsset("image", "/plain.png"));
    await loaded(engine, defineAsset("image", "/real.png"));
    await engine.stop();
    expect(bitmap.closed).toBe(1);
  });

  it("a load that settles after stop() closes its bitmap and stores nothing", async () => {
    const gate = deferred<ImageBitmap>();
    const bitmap = new FakeBitmap();
    const engine = await openAssetsEngine({ image: () => gate.promise });
    const service = engine.inject("assets");
    const ref = defineAsset("image", "/late.png");
    const pending = preloadAsset(engine, ref);
    const outcome = pending.then(
      () => "resolved",
      (error: unknown) => error,
    );
    await engine.stop();
    gate.resolve(bitmap);
    expect(await outcome).toMatchObject({
      code: "ASSETS:LOAD_FAILED",
      kind: "image",
      url: "/late.png",
    });
    expect(bitmap.closed).toBe(1);
    expect(service.has(ref)).toBe(false);
  });

  it("a load in flight during unuse is discarded even after the plugin is used again", async () => {
    const gate = deferred<ImageBitmap>();
    const stale = new FakeBitmap();
    const fresh = new FakeBitmap();
    const engine = await openAssetsEngine({ image: () => gate.promise });
    const ref = defineAsset("image", "/late.png");
    const pending = preloadAsset(engine, ref);
    const outcome = pending.then(
      () => "resolved",
      (error: unknown) => error,
    );
    await engine.unuse("@gwenjs/assets");
    await engine.use(createAssetsPlugin({ loaders: { image: async () => fresh } }));
    const newer = preloadAsset(engine, ref);
    await expect(newer).resolves.toBe(fresh);
    gate.resolve(stale);
    expect(await outcome).toMatchObject({
      code: "ASSETS:LOAD_FAILED",
      kind: "image",
      url: "/late.png",
      message: expect.stringContaining("was discarded"),
    });
    expect(stale.closed).toBe(1);
    expect(engine.inject("assets").get(ref)).toBe(fresh);
  });

  it("a late rejection after unuse does not drop the entry of a newer load", async () => {
    const oldGate = deferred<ImageBitmap>();
    const newGate = deferred<ImageBitmap>();
    const fresh = new FakeBitmap();
    const failure = new TypeError("late");
    const engine = await openAssetsEngine({ image: () => oldGate.promise });
    const ref = defineAsset("image", "/late.png");
    const pending = preloadAsset(engine, ref);
    const outcome = pending.then(
      () => "resolved",
      (error: unknown) => error,
    );
    await engine.unuse("@gwenjs/assets");
    await engine.use(createAssetsPlugin({ loaders: { image: () => newGate.promise } }));
    const newer = preloadAsset(engine, ref);
    oldGate.reject(failure);
    const error = await outcome;
    expect(error).toBeInstanceOf(GwenAssetsError);
    if (!(error instanceof GwenAssetsError)) throw new Error("unreachable");
    expect(error.cause).toBe(failure);
    newGate.resolve(fresh);
    await expect(newer).resolves.toBe(fresh);
    expect(engine.inject("assets").get(ref)).toBe(fresh);
  });
});
