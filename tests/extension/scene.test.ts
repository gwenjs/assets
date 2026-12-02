import { defineScene, onEnter } from "@gwenjs/core/scene";
import { afterEach, describe, expect, it } from "vitest";
import { defineAsset, useAsset } from "../../src/index.js";
import { extensionOf, loaderExtension, stubLoader } from "../support/extension.js";
import { disposeRigs, look, openSceneRig } from "../support/scenes.js";

afterEach(disposeRigs);

describe("assets extension in a scene", () => {
  it("useAsset of a custom kind is ready in onEnter through the loader an extension registered", async () => {
    const mesh = stubLoader("mesh", { vertices: 9 });
    const seen: unknown[] = [];
    const scene = defineScene("game", () => {
      const handle = useAsset(defineAsset("mesh", "/hero.mesh"));
      onEnter(() => {
        seen.push(look(handle));
      });
    });
    const rig = await openSceneRig();
    extensionOf(rig.engine);
    await rig.engine.use(loaderExtension("fx-mesh", [mesh]));
    expect(extensionOf(rig.engine).registrations).toBe(1);
    await rig.routerFor(scene).send("GO");
    expect(seen).toEqual([{ ready: true, value: { vertices: 9 } }]);
    expect(mesh.calls).toEqual(["/hero.mesh"]);
    expect(rig.errors).toEqual([]);
  });
});
