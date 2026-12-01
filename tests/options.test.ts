import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssetLoaders } from "../src/index.js";
import { createAssetsPlugin, defineAsset, preloadAsset } from "../src/index.js";
import { loaded, openAssetsEngine, openEngine, releaseAll, startServer } from "./support/assets.js";

afterEach(async () => {
  vi.unstubAllGlobals();
  await releaseAll();
});

/** Options as a caller outside the type system builds them: from JSON text. */
function fromJson(text: string): Parameters<typeof createAssetsPlugin>[0] {
  return JSON.parse(text);
}

describe("options.validate", () => {
  it("a non-function loader rejects use() with CORE:PLUGIN_OPTIONS_INVALID before setup", async () => {
    const engine = await openEngine();
    await expect(
      engine.use(createAssetsPlugin(fromJson('{"loaders":{"json":42}}'))),
    ).rejects.toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [{ path: "loaders.json", expected: "a function", received: "number 42" }],
    });
    expect(engine.tryInject("assets")).toBeUndefined();
  });

  it("every bad loader is listed, one issue per kind, in json, image, audio order", async () => {
    const engine = await openEngine();
    const plugin = createAssetsPlugin(fromJson('{"loaders":{"audio":"a","json":null,"image":{}}}'));
    expect(plugin.validateOptions().map((issue) => issue.path)).toEqual([
      "loaders.json",
      "loaders.image",
      "loaders.audio",
    ]);
    await expect(engine.use(plugin)).rejects.toMatchObject({ code: "CORE:PLUGIN_OPTIONS_INVALID" });
  });

  it("a loaders value that is not an object is rejected at path loaders", () => {
    for (const text of ['{"loaders":null}', '{"loaders":[]}', '{"loaders":"x"}']) {
      expect(createAssetsPlugin(fromJson(text)).validateOptions()).toMatchObject([
        { path: "loaders", owner: "@gwenjs/assets" },
      ]);
    }
  });

  it("an empty loaders object and no options at all are valid, one bad loader is not", () => {
    const bad = createAssetsPlugin(fromJson('{"loaders":{"json":42}}')).validateOptions();
    expect(bad).toHaveLength(1);
    const valid = [undefined, {}, { loaders: {} }, { loaders: { json: async () => ({}) } }];
    expect(valid.map((options) => createAssetsPlugin(options).validateOptions())).toEqual([
      [],
      [],
      [],
      [],
    ]);
  });

  it("a key that names no built-in kind is ignored", () => {
    const plugin = createAssetsPlugin(fromJson('{"loaders":{"mesh":42,"json":42}}'));
    expect(plugin.validateOptions().map((issue) => issue.path)).toEqual(["loaders.json"]);
  });
});

describe("options defaults", () => {
  it("no options keeps every default loader", async () => {
    const origin = await startServer({ "/a.json": { status: 200, body: '{"d":1}' } });
    const engine = await openAssetsEngine();
    expect(await loaded(engine, defineAsset("json", `${origin}/a.json`))).toEqual({ d: 1 });
  });

  it("a loader set to undefined keeps the default", async () => {
    const origin = await startServer({ "/a.json": { status: 200, body: '{"d":2}' } });
    const engine = await openEngine();
    const loaders: Partial<AssetLoaders> = {};
    Object.defineProperty(loaders, "json", { value: undefined, enumerable: true });
    await engine.use(createAssetsPlugin({ loaders }));
    expect(await loaded(engine, defineAsset("json", `${origin}/a.json`))).toEqual({ d: 2 });
  });

  it("two plugin instances do not share loaders through the defaults object", async () => {
    const injected = vi.fn(async () => ({ injected: true }));
    const first = createAssetsPlugin({ loaders: { json: injected } });
    const second = createAssetsPlugin();
    const [one, two] = [await openEngine(), await openEngine()];
    await one.use(first);
    await two.use(second);
    vi.stubGlobal("fetch", undefined);
    await expect(preloadAsset(one, defineAsset("json", "/a.json"))).resolves.toEqual({
      injected: true,
    });
    await expect(preloadAsset(two, defineAsset("json", "/a.json"))).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
    });
  });
});
