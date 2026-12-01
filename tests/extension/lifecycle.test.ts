import { onCleanup } from "@gwenjs/core";
import { definePlugin } from "@gwenjs/kit/plugin";
import { afterEach, describe, expect, it } from "vitest";
import { ASSETS_PLUGIN_NAME } from "../../src/extension.js";
import { createAssetsPlugin, defineAsset, preloadAsset } from "../../src/index.js";
import { loaded, openAssetsEngine, releaseAll } from "../support/assets.js";
import { extensionOf, loaderExtension, stubLoader } from "../support/extension.js";

afterEach(releaseAll);

describe("assets extension lifecycle", () => {
  it("unuse of an extension disposes its registrations and leaves assets working", async () => {
    const engine = await openAssetsEngine();
    extensionOf(engine);
    await engine.use(loaderExtension("fx-mesh", [stubLoader("mesh", 1), stubLoader("sheet", 2)]));
    expect(extensionOf(engine).registrations).toBe(2);
    await engine.unuse("fx-mesh");
    expect(extensionOf(engine).registrations).toBe(0);
    expect(engine.getStats().plugins).toContain(ASSETS_PLUGIN_NAME);
    await expect(preloadAsset(engine, defineAsset("mesh", "/1.mesh"))).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
    });
  });

  it("the swap order of a hot replace (extension out, assets out, assets in, extension in) keeps the loader working", async () => {
    const engine = await openAssetsEngine();
    extensionOf(engine);
    const extension = loaderExtension("fx-mesh", [stubLoader("mesh", "mesh")]);
    await engine.use(extension);
    expect(await loaded(engine, defineAsset("mesh", "/1.mesh"))).toBe("mesh");
    await engine.unuse("fx-mesh");
    await engine.unuse(ASSETS_PLUGIN_NAME);
    await engine.use(createAssetsPlugin());
    await engine.use(extension);
    expect(extensionOf(engine).registrations).toBe(1);
    expect(await loaded(engine, defineAsset("mesh", "/2.mesh"))).toBe("mesh");
  });

  it("a registration left behind by a removed assets plugin is gone once assets is installed again", async () => {
    const engine = await openAssetsEngine();
    extensionOf(engine).loaders.register("leak", stubLoader("mesh", 1));
    expect(extensionOf(engine).registrations).toBe(1);
    await engine.unuse(ASSETS_PLUGIN_NAME);
    await engine.use(createAssetsPlugin());
    expect(extensionOf(engine).registrations).toBe(0);
    await expect(preloadAsset(engine, defineAsset("mesh", "/1.mesh"))).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
    });
  });

  it("stop() tears the extension down before assets and leaves no registration behind", async () => {
    const engine = await openAssetsEngine();
    extensionOf(engine);
    const seen: Array<{ provided: boolean; registrations: number }> = [];
    const probe = definePlugin({ provides: [] }, () => ({
      name: "fx-probe",
      requires: { plugins: [{ name: "@gwenjs/assets", extensionApi: { major: 1, minor: 0 } }] },
      setup(host) {
        const service = host.inject("assets:extension");
        const dispose = service.loaders.register("fx-probe", stubLoader("mesh", 1));
        onCleanup(() => {
          seen.push({
            provided: host.tryInject("assets:extension") !== undefined,
            registrations: service.registrations,
          });
          dispose();
        });
      },
    }));
    await engine.use(probe());
    const service = extensionOf(engine);
    await engine.stop();
    expect(seen).toEqual([{ provided: true, registrations: 1 }]);
    expect(service.registrations).toBe(0);
  });
});
