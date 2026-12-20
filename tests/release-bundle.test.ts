import { afterAll, describe, expect, it } from "vitest";
import { buildOf, cleanBundles, type FixtureBuild } from "./support/bundle.js";

afterAll(cleanBundles);

/** A property name of the release state: minification keeps it, so it marks the feature code. */
const MARK = "heldBy";

function feature(build: FixtureBuild): { flag: boolean | undefined; code: boolean } {
  return {
    flag: build.flags.assetsRelease,
    code: Object.values(build.chunks).some((text) => text.includes(MARK)),
  };
}

describe("the assetsRelease feature in an app build", () => {
  it('a game that never sets the option has it off and 0 byte of it; assets: "release" on a scene turns it on', async () => {
    const [unused, scene] = [await buildOf("app-with-assets"), await buildOf("app-release-scene")];
    expect({ unused: feature(unused), scene: feature(scene) }).toEqual({
      unused: { flag: false, code: false },
      scene: { flag: true, code: true },
    });
  }, 60_000);

  it('the module default assets({ release: "release" }) in gwen.config.ts turns it on', async () => {
    expect(feature(await buildOf("app-release-default"))).toEqual({ flag: true, code: true });
  }, 60_000);

  it("an invalid module default fails the build with APP:CONFIG_INVALID at the release option of the module call", async () => {
    const outcome = await buildOf("app-release-invalid").then(
      () => "built",
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    expect(outcome).toContain("APP:CONFIG_INVALID");
    // The first entry of `modules`: `assets({ release: "drop" })`.
    expect(outcome).toContain('"modules.0.release"');
    expect(outcome).toContain('"keep" or "release"');
  }, 60_000);
});
