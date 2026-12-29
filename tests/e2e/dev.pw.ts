/**
 * `gwen dev` loads every picture. A built game holds the loader when the build reads
 * `defineAsset("image", ...)`: a ref made by hand is told in dev, before the build.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type {} from "../fixtures/app-pictures/src/plugins/lab.js";
import { openDev } from "./support/dev.js";
import type { DevGame } from "./support/dev.js";
import { png } from "./support/png.js";

const hero = png([200, 30, 90, 255]);
const PICTURES = { "pictures/hero.png": hero, "pictures/other.png": hero };

/** Opens the game and gives what it warns about pictures. */
async function open(page: Page, game: DevGame): Promise<string[]> {
  const warnings: string[] = [];
  page.on("console", (line) => {
    if (line.type() === "warning" && line.text().includes("defineAsset"))
      warnings.push(line.text());
  });
  await page.goto(game.url);
  await expect.poll(() => page.evaluate(() => globalThis.lab !== undefined)).toBe(true);
  return warnings;
}

/** Preloads refs made as `@gwenjs/sprite` makes them (`src/picture.ts`), and says what came. */
const byHand = (page: Page, urls: readonly string[]) =>
  page.evaluate(async (files) => {
    const { engine, assets } = globalThis.lab ?? {};
    if (engine === undefined || assets === undefined) return [];
    const kinds: boolean[] = [];
    for (const url of files) {
      const ref = { kind: "image", url, key: `image:${url}` } as const;
      const value = await assets.preloadAsset(engine, ref);
      // The same url under another key: a second load of the cache.
      await assets.preloadAsset(engine, { ...ref, key: `again:${url}` });
      kinds.push(value instanceof HTMLImageElement);
    }
    return kinds;
  }, urls);

test.describe("no assetsPictures in the config", () => {
  let game: DevGame | undefined;
  test.beforeAll(async () => {
    game = await openDev("app-pictures", PICTURES);
  });
  test.afterAll(() => game?.close());

  test("a picture ref made by hand is loaded, and told once for each url, with the fix", async ({
    page,
  }) => {
    if (game === undefined) throw new Error("no game");
    const warnings = await open(page, game);
    expect(await byHand(page, ["pictures/hero.png", "pictures/other.png"])).toEqual([true, true]);
    expect(warnings).toEqual([
      expect.stringContaining('defineAsset("image", "pictures/hero.png")'),
      expect.stringContaining('defineAsset("image", "pictures/other.png")'),
    ]);
    expect(warnings[0]).toContain("features: { assetsPictures: true }");
  });

  test("a ref of defineAsset, a JSON ref made by hand and a loader of the game: nothing is told", async ({
    page,
  }) => {
    if (game === undefined) throw new Error("no game");
    const warnings = await open(page, game);
    const seen = await page.evaluate(async () => {
      const { engine, assets, pictureOf } = globalThis.lab ?? {};
      if (engine === undefined || assets === undefined || pictureOf === undefined) return undefined;
      const ref = assets.defineAsset("image", "pictures/hero.png");
      const value = await assets.preloadAsset(engine, ref);
      const json = { kind: "json", url: "data:application/json,7", key: "json:7" } as const;
      const seven = await assets.preloadAsset(engine, json);
      engine.inject("assets:extension").loaders.register("game", {
        kind: "image",
        load: async (url) => url,
      });
      const own = { kind: "image", url: "own.png", key: "image:own.png" } as const;
      const loaded: unknown = await assets.preloadAsset(engine, own);
      return { shared: value === pictureOf(engine, ref).source, seven, loaded };
    });
    expect(seen).toEqual({ shared: true, seven: 7, loaded: "own.png" });
    expect(warnings).toEqual([]);
  });
});

test("features.assetsPictures true: a ref made by hand is loaded, and nothing is told", async ({
  page,
}) => {
  const game = await openDev("app-pictures", PICTURES, { assetsPictures: true });
  try {
    const warnings = await open(page, game);
    expect(await byHand(page, ["pictures/hero.png"])).toEqual([true]);
    expect(warnings).toEqual([]);
  } finally {
    await game.close();
  }
});
