import { afterEach, describe, expect, it } from "vitest";
import { ASSETS_EXTENSION_API, ASSETS_PLUGIN_NAME } from "../../src/extension.js";
import { createAssetsPlugin } from "../../src/index.js";
import { openAssetsEngine, releaseAll } from "../support/assets.js";
import { extensionOf, loaderExtension, stubLoader } from "../support/extension.js";

afterEach(releaseAll);

describe("assets extension surface", () => {
  it("assets provides assets:extension with extensionApi 1.0 and no registration", async () => {
    const engine = await openAssetsEngine();
    const service = extensionOf(engine);
    expect(service.extensionApi).toEqual({ major: 1, minor: 0 });
    expect(service.extensionApi).toBe(ASSETS_EXTENSION_API);
    expect(service.registrations).toBe(0);
    expect(engine.getStats().plugins).toContain(ASSETS_PLUGIN_NAME);
  });

  it("the plugin declares extensionApi 1.0 and provides both service keys", () => {
    const plugin = createAssetsPlugin();
    expect(plugin.extensionApi).toEqual({ major: 1, minor: 0 });
    expect(plugin.provides).toEqual(["assets", "assets:extension"]);
    expect(plugin.name).toBe(ASSETS_PLUGIN_NAME);
  });

  it("an extension built for API 1.0 installs and one built for 1.1 is rejected before its setup", async () => {
    const engine = await openAssetsEngine();
    extensionOf(engine);
    await engine.use(loaderExtension("fx-one", [stubLoader("mesh", 1)]));
    expect(engine.getStats().plugins).toContain("fx-one");
    await expect(
      engine.use(loaderExtension("fx-next", [stubLoader("mesh", 2)], 1)),
    ).rejects.toMatchObject({
      code: "CORE:PLUGIN_EXTENSION_API_MISMATCH",
    });
    expect(engine.getStats().plugins).not.toContain("fx-next");
    expect(extensionOf(engine).registrations).toBe(1);
  });

  it("removing assets while an extension is installed rejects CORE:PLUGIN_IN_USE naming it", async () => {
    const engine = await openAssetsEngine();
    extensionOf(engine);
    await engine.use(loaderExtension("fx-one", [stubLoader("mesh", 1)]));
    await expect(engine.unuse(ASSETS_PLUGIN_NAME)).rejects.toMatchObject({
      code: "CORE:PLUGIN_IN_USE",
      dependents: ["fx-one"],
    });
    expect(extensionOf(engine).registrations).toBe(1);
  });

  it("two engines keep their own service: a registration on one is not seen on the other", async () => {
    const [one, two] = [await openAssetsEngine(), await openAssetsEngine()];
    extensionOf(one);
    await one.use(loaderExtension("fx-one", [stubLoader("mesh", 1), stubLoader("sheet", 2)]));
    expect(extensionOf(one).registrations).toBe(2);
    expect(extensionOf(two).registrations).toBe(0);
    expect(extensionOf(one) === extensionOf(two)).toBe(false);
  });
});
