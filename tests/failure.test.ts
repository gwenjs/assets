import { afterEach, describe, expect, it, vi } from "vitest";
import { defineScene, onEnter, onExit, useSystem } from "@gwenjs/core/scene";
import { defineSystem, onUpdate } from "@gwenjs/core/system";
import { defineAsset, GwenAssetsError, useAsset } from "../src/index.js";
import { deferred, FakeBitmap, releaseAll, startServer } from "./support/assets.js";
import { disposeRigs, openSceneRig } from "./support/scenes.js";

afterEach(async () => {
  vi.unstubAllGlobals();
  await disposeRigs();
  await releaseAll();
});

/** The rejection of `promise`; the first assertion of a failing test, so a resolve is an assertion failure. */
async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  const outcome = await promise.then(
    () => ({ resolved: true as const }),
    (error: unknown) => ({ resolved: false as const, error }),
  );
  expect(outcome.resolved, "send() rejects").toBe(false);
  return outcome.resolved ? undefined : outcome.error;
}

function gameUsing(...urls: string[]) {
  const entered: number[] = [];
  const scene = defineScene("game", () => {
    for (const url of urls) useAsset(defineAsset("json", url));
    onEnter(() => {
      entered.push(1);
    });
  });
  return { scene, entered };
}

describe("a failed preload", () => {
  it("a 404 rejects send() with CORE:SCENE_PRELOAD_FAILED whose cause is a GwenAssetsError with kind and url", async () => {
    const origin = await startServer({});
    const url = `${origin}/gone.json`;
    const game = gameUsing(url);
    const rig = await openSceneRig();
    const error = await rejectionOf(rig.routerFor(game.scene).send("GO"));
    expect(error).toMatchObject({ code: "CORE:SCENE_PRELOAD_FAILED", scene: "game", from: "menu" });
    const cause = error instanceof Error ? error.cause : undefined;
    expect(cause).toBeInstanceOf(GwenAssetsError);
    expect(cause).toMatchObject({ code: "ASSETS:LOAD_FAILED", kind: "json", url });
    expect(cause instanceof Error ? cause.message : "").toContain("HTTP 404");
  });

  it("a decode failure rejects the same way with DECODE_FAILED", async () => {
    const origin = await startServer({ "/bad.json": { status: 200, body: "{not json" } });
    const url = `${origin}/bad.json`;
    const game = gameUsing(url);
    const rig = await openSceneRig();
    const error = await rejectionOf(rig.routerFor(game.scene).send("GO"));
    expect(error).toMatchObject({ code: "CORE:SCENE_PRELOAD_FAILED" });
    const cause = error instanceof Error ? error.cause : undefined;
    expect(cause).toMatchObject({ code: "ASSETS:DECODE_FAILED", kind: "json", url });
  });

  it("router.current is unchanged, onExit and onEnter do not run and the current scene's systems keep running", async () => {
    const origin = await startServer({});
    let ticks = 0;
    let exits = 0;
    const counter = defineSystem("counter", () => {
      onUpdate(() => {
        ticks += 1;
      });
    });
    const menu = defineScene("menu", () => {
      useSystem(counter());
      onExit(() => {
        exits += 1;
      });
    });
    const game = gameUsing(`${origin}/gone.json`);
    const rig = await openSceneRig();
    const nav = rig.routerFor(game.scene, undefined, menu);
    await rig.engine.hooks.callHook("scene:enter", "menu");
    await rig.advance(2);
    expect(ticks, "the menu system runs before the failed send").toBe(2);
    await rejectionOf(nav.send("GO"));
    const before = ticks;
    await rig.advance(3);
    expect(nav.current).toBe("menu");
    expect(exits).toBe(0);
    expect(game.entered).toEqual([]);
    expect(ticks - before).toBe(3);
  });

  it("the failed entry is removed and a second send() retries and succeeds", async () => {
    let calls = 0;
    const game = gameUsing("/flaky.json");
    const rig = await openSceneRig({
      json: async (url) => {
        calls += 1;
        if (calls === 1)
          throw new GwenAssetsError("ASSETS:LOAD_FAILED", "first try", { kind: "json", url });
        return { attempt: calls };
      },
    });
    const nav = rig.routerFor(game.scene);
    await rejectionOf(nav.send("GO"));
    expect(rig.engine.inject("assets").has(defineAsset("json", "/flaky.json"))).toBe(false);
    await nav.send("GO");
    expect(calls).toBe(2);
    expect(nav.current).toBe("game");
    expect(rig.engine.inject("assets").get(defineAsset("json", "/flaky.json"))).toEqual({
      attempt: 2,
    });
  });

  it("a host without fetch and with no injected loader gives LOADER_UNAVAILABLE as cause", async () => {
    const game = gameUsing("/a.json");
    const rig = await openSceneRig();
    vi.stubGlobal("fetch", undefined);
    const error = await rejectionOf(rig.routerFor(game.scene).send("GO"));
    const cause = error instanceof Error ? error.cause : undefined;
    expect(cause).toMatchObject({
      code: "ASSETS:LOADER_UNAVAILABLE",
      kind: "json",
      url: "/a.json",
    });
  });

  it("an assets plugin that is not installed gives CORE:PLUGIN_NOT_FOUND as cause", async () => {
    const game = gameUsing("/a.json");
    const rig = await openSceneRig(false);
    const error = await rejectionOf(rig.routerFor(game.scene).send("GO"));
    expect(error).toMatchObject({ code: "CORE:SCENE_PRELOAD_FAILED" });
    const cause = error instanceof Error ? error.cause : undefined;
    expect(cause).toMatchObject({ code: "CORE:PLUGIN_NOT_FOUND" });
  });

  it("nothing is emitted on engine.errors by the assets package: the only entry is the core warning", async () => {
    const game = gameUsing("/a.json");
    const rig = await openSceneRig({
      json: async (url) => {
        throw new GwenAssetsError("ASSETS:LOAD_FAILED", "down", { kind: "json", url });
      },
    });
    await rejectionOf(rig.routerFor(game.scene).send("GO"));
    expect(rig.errors.map((entry) => entry.code)).toEqual(["CORE:SCENE_PRELOAD_FAILED"]);
    expect(rig.errors.map((entry) => entry.level)).toEqual(["warning"]);
  });

  it("an asset that loaded before another failed stays cached", async () => {
    const good = defineAsset("json", "/good.json");
    const game = gameUsing("/good.json", "/bad.json");
    const rig = await openSceneRig({
      json: async (url) => {
        if (url === "/bad.json")
          throw new GwenAssetsError("ASSETS:LOAD_FAILED", "down", { kind: "json", url });
        return { good: true };
      },
    });
    await rejectionOf(rig.routerFor(game.scene).send("GO"));
    expect(rig.engine.inject("assets").has(good)).toBe(true);
    expect(rig.engine.inject("assets").has(defineAsset("json", "/bad.json"))).toBe(false);
  });

  it("a stop() during the preload rejects the pending send with the discard cause and closes the late bitmap", async () => {
    const gate = deferred<ImageBitmap>();
    const bitmap = new FakeBitmap();
    const scene = defineScene("game", () => {
      useAsset(defineAsset("image", "/a.png"));
    });
    const rig = await openSceneRig({ image: () => gate.promise });
    const pending = rig.routerFor(scene).send("GO");
    await new Promise((resolve) => setImmediate(resolve));
    await rig.engine.stop();
    gate.resolve(bitmap);
    const error = await rejectionOf(pending);
    expect(error).toMatchObject({ code: "CORE:SCENE_PRELOAD_FAILED" });
    const cause = error instanceof Error ? error.cause : undefined;
    expect(cause).toMatchObject({ code: "ASSETS:LOAD_FAILED", kind: "image", url: "/a.png" });
    expect(cause instanceof Error ? cause.message : "").toContain("was discarded");
    expect(bitmap.closed).toBe(1);
  });
});
