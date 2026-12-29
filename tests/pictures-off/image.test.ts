import { afterEach, describe, expect, it, vi } from "vitest";
import { defineAsset, preloadAsset } from "../../src/index.js";
import { FakeBitmap, openAssetsEngine, releaseAll } from "../support/assets.js";

afterEach(async () => {
  vi.unstubAllGlobals();
  await releaseAll();
});

const HERO = defineAsset("image", "/hero.png");

describe("assetsPictures off in the build", () => {
  it("a picture rejects ASSETS:LOADER_UNAVAILABLE, and the message names the feature to set", async () => {
    vi.stubGlobal("Image", class {});
    await expect(preloadAsset(await openAssetsEngine(), HERO)).rejects.toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
      kind: "image",
      url: "/hero.png",
      message: expect.stringContaining("features: { assetsPictures: true }"),
    });
  });

  it("the image loader of the game still works", async () => {
    const bitmap = new FakeBitmap();
    const engine = await openAssetsEngine({ image: async () => bitmap });
    await expect(preloadAsset(engine, HERO)).resolves.toBe(bitmap);
  });
});
