import { afterEach, describe, expect, it } from "vitest";
import { defineScene, onEnter } from "@gwenjs/core/scene";
import { defineAsset, useAsset } from "../src/index.js";
import { releaseAll, SilentAudioBuffer, startServer } from "./support/assets.js";
import { disposeRigs, look, openSceneRig } from "./support/scenes.js";

afterEach(async () => {
  await disposeRigs();
  await releaseAll();
});

describe("audio in a headless host", () => {
  it("a scene with an audio ref and the default loader rejects with cause ASSETS:LOADER_UNAVAILABLE", async () => {
    expect(typeof OfflineAudioContext).toBe("undefined");
    const origin = await startServer({ "/a.ogg": { status: 200, body: "bytes" } });
    const url = `${origin}/a.ogg`;
    const scene = defineScene("game", () => {
      useAsset(defineAsset("audio", url));
    });
    const rig = await openSceneRig();
    const outcome = await rig
      .routerFor(scene)
      .send("GO")
      .then(
        () => ({ resolved: true as const }),
        (error: unknown) => ({ resolved: false as const, error }),
      );
    expect(outcome.resolved, "send() rejects").toBe(false);
    const error = outcome.resolved ? undefined : outcome.error;
    expect(error).toMatchObject({ code: "CORE:SCENE_PRELOAD_FAILED" });
    const cause = error instanceof Error ? error.cause : undefined;
    expect(cause).toMatchObject({ code: "ASSETS:LOADER_UNAVAILABLE", kind: "audio", url });
  });

  it("the documented stub audio loader makes the handle ready in onEnter", async () => {
    const buffer = new SilentAudioBuffer();
    const seen: unknown[] = [];
    const scene = defineScene("game", () => {
      const handle = useAsset(defineAsset("audio", "/a.ogg"));
      onEnter(() => {
        seen.push(look(handle));
      });
    });
    const rig = await openSceneRig({ audio: async () => buffer });
    await rig.routerFor(scene).send("GO");
    expect(seen).toEqual([{ ready: true, value: buffer }]);
  });
});
