/** The pictures a game loads itself, in Chromium. */
import { expect, test } from "@playwright/test";
import type {} from "../fixtures/app-pictures/src/plugins/lab.js";
import { openGame } from "./support/game.js";
import type { Game } from "./support/game.js";
import { png } from "./support/png.js";

const HERO = "/pictures/hero.png";
let game: Game | undefined;

test.beforeAll(async () => {
  game = await openGame("app-pictures", { [HERO]: png([200, 30, 90, 255]) });
});
test.afterAll(() => game?.close());

for (const way of ["createAssetsPlugin({ loaders })", "assets:extension"] as const) {
  test(`${way}: the game draws its own ImageBitmap, and it is closed when the engine stops`, async ({
    page,
  }) => {
    await page.goto(game?.url ?? "");
    await expect.poll(() => page.evaluate(() => globalThis.lab !== undefined)).toBe(true);
    const before = game?.asked(HERO) ?? 0;
    const seen = await page.evaluate(
      async ([url, how]) => {
        const { engine, assets } = globalThis.lab ?? {};
        if (engine === undefined || assets === undefined) return "no game";
        const made: ImageBitmap[] = [];
        const load = async (file: string) => {
          const bitmap = await createImageBitmap(await (await fetch(file)).blob());
          made.push(bitmap);
          return bitmap;
        };
        if (how === "assets:extension") {
          engine.inject("assets:extension").loaders.register("game", { kind: "image", load });
        } else {
          await engine.unuse("@gwenjs/assets");
          await engine.use(assets.createAssetsPlugin({ loaders: { image: load } }));
        }
        const picture = await assets.preloadAsset(engine, assets.defineAsset("image", url));
        const context = new OffscreenCanvas(1, 1).getContext("2d");
        context?.drawImage(picture, 0, 0);
        const drawn = {
          own: made.length === 1 && picture === made[0],
          pixel: [...(context?.getImageData(0, 0, 1, 1).data ?? [])],
          width: picture.width,
        };
        await engine.stop();
        // A closed bitmap has no size.
        return { ...drawn, closed: picture.width };
      },
      [HERO, way] as const,
    );
    expect(seen).toEqual({ own: true, pixel: [200, 30, 90, 255], width: 1, closed: 0 });
    expect((game?.asked(HERO) ?? 0) - before).toBe(1);
  });
}

test('assets: "release" closes the bitmap of the loader of the game, and leaves pictureOf alone', async ({
  page,
}) => {
  await page.goto(game?.url ?? "");
  await expect.poll(() => page.evaluate(() => globalThis.lab !== undefined)).toBe(true);
  const seen = await page.evaluate(async () => {
    const { engine, pictureOf } = globalThis.lab ?? {};
    if (engine === undefined || pictureOf === undefined) return "no game";
    const made: ImageBitmap[] = [];
    engine.inject("assets:extension").loaders.register("game", {
      kind: "image",
      async load(file) {
        const bitmap = await createImageBitmap(await (await fetch(file)).blob());
        made.push(bitmap);
        return bitmap;
      },
    });
    const now = () => pictureOf(engine, { kind: "image", key: "any", url: "pictures/hero.png" });
    const picture = now();
    await engine.inject("scenes").replace("level");
    const live = made.map((bitmap) => bitmap.width);
    await engine.inject("scenes").replace("main");
    return { live, after: made.map((bitmap) => bitmap.width), kept: now() === picture };
  });
  expect(seen).toEqual({ live: [1], after: [0], kept: true });
});
