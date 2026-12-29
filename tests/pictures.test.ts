import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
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
  it("a game with no asset has it off and 0 byte of the picture loader", async () => {
    expect(pictures(await buildOf("app-with-assets"))).toEqual({ flag: false, files: 0 });
  }, 60_000);

  it('one defineAsset("image", ...) turns it on, and the loader is a file of its own', async () => {
    const build = await buildOf("app-one-picture");
    expect(pictures(build)).toEqual({ flag: true, files: 1 });
    const entry = Object.values(build.chunks).filter((text) => text.includes("createEngine"));
    expect(entry.map((text) => text.includes(LOADER))).toEqual([false]);
  }, 60_000);

  it("sounds and JSON only: it is off, 0 byte of the loader and of its lazy import, and one file", async () => {
    const build = await buildOf("app-sounds");
    const text = Object.values(build.chunks).join("\n");
    expect({
      ...pictures(build),
      all: Object.keys(build.chunks).length,
      lazy: text.includes("vite:preloadError"),
    }).toEqual({ flag: false, files: 0, all: 1, lazy: false });
    // The game is there: the names of its two files.
    expect(["/jump.wav", "/level.json"].filter((file) => !text.includes(file))).toEqual([]);
  }, 60_000);

  it("a kind that the build cannot read turns it on", async () => {
    expect(pictures(await buildOf("app-image-kind"))).toEqual({ flag: true, files: 1 });
  }, 60_000);

  it("the dev warning for a ref made by hand has 0 byte in the build", async () => {
    const WARNING = "is made by hand";
    expect(readFileSync(path.join(root, "dist/index.js"), "utf8")).toContain(WARNING);
    const text = Object.values((await buildOf("app-pictures")).chunks).join("\n");
    expect(text).toContain(LOADER);
    expect(text).not.toContain(WARNING);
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
