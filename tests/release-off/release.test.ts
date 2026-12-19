import { afterEach, describe, expect, it } from "vitest";
import { defineScene } from "#gwen/scene";
import { createAssetsPlugin, defineAsset, useAsset } from "../../src/index.js";
import { FakeBitmap, openEngine, releaseAll } from "../support/assets.js";
import { disposeRigs, openSceneRig } from "../support/scenes.js";

afterEach(async () => {
  await disposeRigs();
  await releaseAll();
});

describe("assetsRelease off in the build", () => {
  it('the module default release: "release" rejects use() with ASSETS:FEATURE_DISABLED in dev; prod has no byte for it', async () => {
    const engine = await openEngine();
    const error = await engine.use(createAssetsPlugin({ release: "release" })).then(
      () => ({ code: "none", message: "" }),
      (rejection: unknown) => rejection,
    );
    expect(error).toMatchObject(
      __GWEN_DEV__
        ? {
            code: "ASSETS:FEATURE_DISABLED",
            message: expect.stringContaining(
              'assets.release needs the build feature "assetsRelease", which is off in this build.',
            ),
          }
        : { code: "none" },
    );
  });

  it('a scene with assets: "release" keeps its asset: the release code is not in the build', async () => {
    const made: FakeBitmap[] = [];
    const image = async (): Promise<ImageBitmap> => {
      const bitmap = new FakeBitmap();
      made.push(bitmap);
      return bitmap;
    };
    const rig = await openSceneRig({ image });
    const A = defineScene(
      "A",
      () => {
        useAsset(defineAsset("image", "/x.png"));
      },
      { assets: "release" },
    );
    const nav = await rig.start([defineScene("B", () => {})], A);
    await nav.replace("B");
    expect(made.map((bitmap) => bitmap.closed)).toEqual([0]);
  });
});
