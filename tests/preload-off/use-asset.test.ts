import { afterEach, describe, expect, it } from "vitest";
import { defineScene } from "#gwen/scene";
import { defineAsset, useAsset } from "../../src/index.js";
import { disposeRigs, openSceneRig } from "../support/scenes.js";

afterEach(disposeRigs);

/** What `useAsset` throws in the factory of a scene entered from the menu. */
async function thrownByUseAsset(): Promise<unknown[]> {
  const thrown: unknown[] = [];
  const scene = defineScene("game", () => {
    try {
      useAsset(defineAsset("json", "/hero.json"));
    } catch (error) {
      thrown.push(error);
    }
  });
  const rig = await openSceneRig({ json: async () => ({ hero: true }) });
  await rig.enter(scene);
  return thrown;
}

describe("useAsset in a build with features.scenePreload false", () => {
  it.runIf(__GWEN_DEV__)(
    "dev: useAsset throws ASSETS:FEATURE_DISABLED naming the asset and the feature",
    async () => {
      const thrown = await thrownByUseAsset();
      expect(thrown).toHaveLength(1);
      expect(thrown[0]).toMatchObject({
        code: "ASSETS:FEATURE_DISABLED",
        kind: "json",
        url: "/hero.json",
        composable: "useAsset",
        hint: "Set features.scenePreload = true in gwen.config.ts.",
      });
      expect(thrown[0] instanceof Error ? thrown[0].message : "").toContain(
        'useAsset() needs the build feature "scenePreload", which is off in this build.',
      );
    },
  );

  it.runIf(!__GWEN_DEV__)(
    "prod: the dev check is left out, the core onPreload() refusal is what throws",
    async () => {
      const thrown = await thrownByUseAsset();
      expect(thrown).toHaveLength(1);
      expect(thrown[0]).toMatchObject({ code: "CORE:FEATURE_DISABLED", composable: "onPreload" });
    },
  );
});
