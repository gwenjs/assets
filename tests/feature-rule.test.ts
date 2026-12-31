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
  it("a game that imports useAsset builds with scenePreload on and no features key, where the same game without the use has it off", async () => {
    const [use, noUse] = [await buildOf("app-use-asset-import"), await buildOf("app-with-assets")];
    expect({ use: use.flags.scenePreload, noUse: noUse.flags.scenePreload }).toEqual({
      use: true,
      noUse: false,
    });
  }, 60_000);

  it("a game that calls useAsset through the auto-import builds with scenePreload on, where the same game without the use has it off", async () => {
    const [use, noUse] = [await buildOf("app-use-asset-auto"), await buildOf("app-with-assets")];
    expect({ use: use.flags.scenePreload, noUse: noUse.flags.scenePreload }).toEqual({
      use: true,
      noUse: false,
    });
  }, 60_000);

  it("a game with the assets module and no use of useAsset builds with scenePreload off", async () => {
    const { flags } = await buildOf("app-with-assets");
    expect(flags.scenePreload).toBe(false);
  }, 60_000);

  it("features.scenePreload false fails the build with VITE:FEATURE_OFF on each game line that uses useAsset, not on defineAsset alone", async () => {
    const message = await failureOf(buildOf("app-use-asset-off"));
    expect(message).toContain("VITE:FEATURE_OFF");
    expect(gameUses(message)).toEqual([
      // The call is on line 4. Before gwenjs/gwen#2410, GWEN gives 1, its line in the compiled code.
      // `1` leaves this pattern once #2410 is in every GWEN this test runs with.
      expect.stringMatching(/^src\/scenes\/level\.ts:[14] useAsset\(\)$/),
      "src/scenes/main.ts:2 useAsset()",
    ]);
  }, 60_000);
});
