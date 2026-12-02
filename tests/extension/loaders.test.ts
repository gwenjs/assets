import type { GwenErrorPayload } from "@gwenjs/schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAssetsPlugin, defineAsset, preloadAsset } from "../../src/index.js";
import { loaded, openAssetsEngine, openEngine, releaseAll } from "../support/assets.js";
import { extensionOf, stubLoader } from "../support/extension.js";

afterEach(async () => {
  vi.unstubAllGlobals();
  await releaseAll();
});

describe("assets extension loaders", () => {
  it("a loader registered for a custom kind loads that kind with the url", async () => {
    const engine = await openAssetsEngine();
    const mesh = stubLoader("mesh", { vertices: 3 });
    extensionOf(engine).loaders.register("fx-mesh", mesh);
    expect(await loaded(engine, defineAsset("mesh", "/a.mesh"))).toEqual({ vertices: 3 });
    expect(mesh.calls).toEqual(["/a.mesh"]);
  });

  it("a loader registered for one kind is not called for another kind", async () => {
    vi.stubGlobal("fetch", undefined);
    const engine = await openAssetsEngine();
    const mesh = stubLoader("mesh", 1);
    extensionOf(engine).loaders.register("fx-mesh", mesh);
    await expect(preloadAsset(engine, defineAsset("json", "/a.json"))).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
      kind: "json",
    });
    expect(mesh.calls).toEqual([]);
  });

  it("a registered loader replaces the default loader of a built-in kind", async () => {
    vi.stubGlobal("fetch", undefined);
    const engine = await openAssetsEngine();
    extensionOf(engine).loaders.register("fx-json", stubLoader("json", { from: "extension" }));
    expect(await loaded(engine, defineAsset("json", "/a.json"))).toEqual({ from: "extension" });
  });

  it("a loader injected through createAssetsPlugin wins over a registered one of the same kind", async () => {
    const engine = await openEngine();
    await engine.use(createAssetsPlugin({ loaders: { json: async () => ({ from: "options" }) } }));
    const registered = stubLoader("json", { from: "extension" });
    extensionOf(engine).loaders.register("fx-json", registered);
    expect(await loaded(engine, defineAsset("json", "/a.json"))).toEqual({ from: "options" });
    expect(registered.calls).toEqual([]);
  });

  it("the last registered loader of a kind wins and the previous one is used again once it is disposed", async () => {
    const engine = await openAssetsEngine();
    const { loaders } = extensionOf(engine);
    loaders.register("fx-a", stubLoader("mesh", "a"));
    const disposeB = loaders.register("fx-b", stubLoader("mesh", "b"));
    expect(await loaded(engine, defineAsset("mesh", "/1.mesh"))).toBe("b");
    disposeB();
    expect(await loaded(engine, defineAsset("mesh", "/2.mesh"))).toBe("a");
  });

  it("a kind falls back to ASSETS:LOADER_UNAVAILABLE once its only registration is disposed", async () => {
    const engine = await openAssetsEngine();
    const dispose = extensionOf(engine).loaders.register("fx-mesh", stubLoader("mesh", 1));
    expect(await loaded(engine, defineAsset("mesh", "/1.mesh"))).toBe(1);
    dispose();
    await expect(preloadAsset(engine, defineAsset("mesh", "/2.mesh"))).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
      kind: "mesh",
      url: "/2.mesh",
    });
  });

  it("registrations counts the live registrations and returns to 0 after each disposer", async () => {
    const engine = await openAssetsEngine();
    const service = extensionOf(engine);
    expect(service.registrations).toBe(0);
    const first = service.loaders.register("fx-a", stubLoader("mesh", 1));
    const second = service.loaders.register("fx-a", stubLoader("sheet", 2));
    expect(service.registrations).toBe(2);
    first();
    first();
    expect(service.registrations).toBe(1);
    second();
    expect(service.registrations).toBe(0);
  });

  it("a registered loader that rejects fails that asset with ASSETS:LOAD_FAILED and stays registered", async () => {
    const engine = await openAssetsEngine();
    const service = extensionOf(engine);
    const boom = new Error("boom");
    service.loaders.register("fx-mesh", {
      kind: "mesh",
      load: () => Promise.reject(boom),
    });
    const ref = defineAsset("mesh", "/bad.mesh");
    const errors: GwenErrorPayload[] = [];
    const unsubscribe = engine.errors.on((entry) => {
      errors.push(entry);
    });
    try {
      await expect(preloadAsset(engine, ref)).rejects.toMatchObject({
        code: "ASSETS:LOAD_FAILED",
        kind: "mesh",
        url: "/bad.mesh",
        cause: boom,
      });
      expect(service.registrations).toBe(1);
      expect(errors).toEqual([]);
    } finally {
      unsubscribe();
    }
  });

  it("a registered loader that throws before it returns a promise also fails that asset with ASSETS:LOAD_FAILED", async () => {
    const engine = await openAssetsEngine();
    const boom = new Error("sync boom");
    extensionOf(engine).loaders.register("fx-mesh", {
      kind: "mesh",
      load() {
        throw boom;
      },
    });
    const errors: GwenErrorPayload[] = [];
    const unsubscribe = engine.errors.on((entry) => {
      errors.push(entry);
    });
    try {
      await expect(preloadAsset(engine, defineAsset("mesh", "/bad.mesh"))).rejects.toMatchObject({
        code: "ASSETS:LOAD_FAILED",
        cause: boom,
      });
      expect(extensionOf(engine).registrations).toBe(1);
      expect(errors).toEqual([]);
    } finally {
      unsubscribe();
    }
  });

  it("an asset already cached is not loaded again when a loader is registered afterwards", async () => {
    const engine = await openAssetsEngine();
    const { loaders } = extensionOf(engine);
    loaders.register("fx-a", stubLoader("mesh", "first"));
    const ref = defineAsset("mesh", "/1.mesh");
    expect(await loaded(engine, ref)).toBe("first");
    const later = stubLoader("mesh", "second");
    loaders.register("fx-b", later);
    expect(await loaded(engine, ref)).toBe("first");
    expect(later.calls).toEqual([]);
  });

  it("two engines load a custom kind through their own registrations", async () => {
    const [one, two] = [await openAssetsEngine(), await openAssetsEngine()];
    extensionOf(one).loaders.register("fx-mesh", stubLoader("mesh", "one"));
    await expect(preloadAsset(two, defineAsset("mesh", "/1.mesh"))).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
    });
    expect(await loaded(one, defineAsset("mesh", "/1.mesh"))).toBe("one");
  });
});
