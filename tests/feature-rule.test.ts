import { afterAll, describe, expect, it } from "vitest";
import { buildOf, cleanBundles } from "./support/bundle.js";

afterAll(cleanBundles);

/** The message of the build failure, so that a build that passes fails an assertion instead. */
async function failureOf(promise: Promise<unknown>): Promise<string> {
  const outcome = await promise.then(
    () => ({ resolved: true as const }),
    (error: unknown) => ({ resolved: false as const, error }),
  );
  expect(outcome.resolved, "the build fails").toBe(false);
  if (outcome.resolved) return "";
  return outcome.error instanceof Error ? outcome.error.message : String(outcome.error);
}

/** The game lines a VITE:FEATURE_OFF message names, as `<file>:<line> <what>`. */
function gameUses(message: string): string[] {
  return [...message.matchAll(/(src\/scenes\/\w+\.ts):(\d+) uses (\S+)/g)]
    .map(([, file, line, what]) => `${file}:${line} ${what}`)
    .sort();
}

describe("the assets module turns scenePreload on for a use of useAsset", () => {
  it("a game that imports useAsset builds with scenePreload on and no features key", async () => {
    const { flags } = await buildOf("app-use-asset-import");
    expect(flags.scenePreload).toBe(true);
  }, 60_000);

  it("a game that calls useAsset through the auto-import builds with scenePreload on", async () => {
    const { flags } = await buildOf("app-use-asset-auto");
    expect(flags.scenePreload).toBe(true);
  }, 60_000);

  it("features.scenePreload false fails the build with VITE:FEATURE_OFF on each game line that uses useAsset, not on defineAsset alone", async () => {
    const message = await failureOf(buildOf("app-use-asset-off"));
    expect(message).toContain("VITE:FEATURE_OFF");
    expect(gameUses(message)).toEqual([
      "src/scenes/level.ts:1 useAsset()",
      "src/scenes/main.ts:2 useAsset()",
    ]);
  }, 60_000);
});
