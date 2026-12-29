import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { buildOf, cleanBundles } from "./support/bundle.js";
import type { FixtureBuild } from "./support/bundle.js";
import { root } from "./support/repo.js";

afterAll(cleanBundles);

/** The message of the picture loader of `@gwenjs/renderer-core`. Its error code is in every game. */
const LOADER = "cannot be loaded.";

function pictures(build: FixtureBuild): { flag: boolean | undefined; files: number } {
  return {
    flag: build.flags.assetsPictures,
    files: Object.values(build.chunks).filter((text) => text.includes(LOADER)).length,
  };
}

describe("the assetsPictures feature in an app build", () => {
  it("a game with no asset has it off and 0 byte of the picture loader; a picture turns it on", async () => {
    const [none, image] = [await buildOf("app-with-assets"), await buildOf("app-pictures")];
    expect({ none: pictures(none), image: pictures(image).flag }).toEqual({
      none: { flag: false, files: 0 },
      image: true,
    });
  }, 60_000);

  it("sounds and JSON only: the loader is a file of its own, that the entry does not hold", async () => {
    const build = await buildOf("app-sounds");
    expect(pictures(build)).toEqual({ flag: true, files: 1 });
    const entry = Object.entries(build.chunks).filter(([, text]) => text.includes("createEngine"));
    expect(entry.length).toBeGreaterThan(0);
    expect(entry.filter(([, text]) => text.includes(LOADER))).toEqual([]);
  }, 60_000);

  it("sounds and JSON only, with features.assetsPictures false: 0 byte of the loader, and no more files", async () => {
    const [off, on] = [await buildOf("app-sounds-only"), await buildOf("app-sounds")];
    expect(pictures(off)).toEqual({ flag: false, files: 0 });
    expect(Object.keys(on.chunks).length - Object.keys(off.chunks).length).toBe(1);
  }, 60_000);
});

describe("a game whose renderer imports @gwenjs/renderer-core at once", () => {
  it("builds with no warning about the import that this package does later", async () => {
    const { chunks, warnings } = await buildOf("app-pictures");
    expect(Object.values(chunks).some((text) => text.includes(LOADER))).toBe(true);
    expect(warnings.filter((text) => text.includes("renderer-core"))).toEqual([]);
  }, 60_000);
});

describe("a headless host", () => {
  it("plain Node imports the built package, with no Vite to resolve the #gwen entries", async () => {
    const entry = pathToFileURL(path.join(root, "dist/index.js")).href;
    const code = `import(${JSON.stringify(entry)}).then((m) => console.log(m.defineAsset("json", "/a.json").key))`;
    const { stdout } = await promisify(execFile)(process.execPath, ["-e", code], { cwd: root });
    expect(stdout.trim()).toBe("json:/a.json");
  });
});
