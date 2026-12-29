/**
 * The pictures of `@gwenjs/assets` in a built game: the ones that `pictureOf` gives to a renderer.
 * Chromium answers a url it has decoded with no request, so a test compares the objects, or moves
 * the base of the page: the same relative url is then another file for the server.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type {} from "../fixtures/app-pictures/src/plugins/lab.js";
import { openGame } from "./support/game.js";
import type { Game } from "./support/game.js";
import { png } from "./support/png.js";

const COLOUR = [200, 30, 90, 255] as const;
const hero = png(COLOUR);
/** Soft edges: no colour here is one that a multiplication by its alpha keeps. */
const SOFT = [
  [200, 30, 90, 128],
  [10, 220, 130, 64],
  [255, 255, 255, 200],
  [240, 120, 60, 16],
] as const;
const soft = png(...SOFT);
const FILE = "/pictures/hero.png";

let game: Game;
let problems: string[] = [];

test.beforeAll(async () => {
  game = await openGame("app-pictures", {
    [FILE]: hero,
    "/moved/pictures/hero.png": hero,
    "/pictures/late.png": hero,
    "/moved/pictures/late.png": hero,
    "/pictures/soft.png": soft,
    "/pictures/soft-again.png": soft,
  });
});
test.afterAll(() => game?.close());

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(game.url);
  await expect.poll(() => page.evaluate(() => globalThis.lab !== undefined)).toBe(true);
});
test.afterEach(() => expect(problems).toEqual([]));

/** The requests for `file` since this call. */
function count(file: string): () => number {
  const before = game.asked(file);
  return () => game.asked(file) - before;
}

const go = (page: Page, scene: string) =>
  page.evaluate(async (name) => {
    await globalThis.lab?.engine.inject("scenes").replace(name);
  }, scene);

/** Relative urls start from `/moved/` now. */
const move = (page: Page) =>
  page.evaluate(() => {
    document.head.appendChild(document.createElement("base")).href = "/moved/";
  });

/** The pixel that the actor on the screen draws from now on. */
async function drawn(page: Page): Promise<readonly number[] | undefined> {
  await page.evaluate(async () => {
    if (globalThis.lab?.drawn !== undefined) globalThis.lab.drawn.pixel = [];
    for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
  });
  return page.evaluate(() => globalThis.lab?.drawn?.pixel);
}

/** `pictureOf` of the hero gives the picture that the last actor draws. */
const isDrawnOne = (page: Page) =>
  page.evaluate(() => {
    const { engine, pictureOf, drawn } = globalThis.lab ?? {};
    if (engine === undefined || pictureOf === undefined) return undefined;
    const ref = { kind: "image", key: "any", url: "pictures/hero.png" } as const;
    return pictureOf(engine, ref) === drawn?.picture;
  });

test("a picture that the scene preloads is the one its actor draws: one object, one request", async ({
  page,
}) => {
  const requests = count(FILE);
  await go(page, "level");
  expect(await drawn(page)).toEqual(COLOUR);
  const same = await page.evaluate(() => {
    const { engine, drawn: painted } = globalThis.lab ?? {};
    const ref = { kind: "image", key: "image:pictures/hero.png", url: "" } as const;
    const value = engine?.inject("assets").get(ref);
    return { element: value instanceof HTMLImageElement, drawn: value === painted?.picture.source };
  });
  expect(same).toEqual({ element: true, drawn: true });
  expect(requests()).toBe(1);
});

for (const first of ["preloadAsset", "pictureOf"] as const) {
  test(`${first} is still loading when the other asks: one load`, async ({ page }) => {
    const [requests, second] = [count("/pictures/late.png"), count("/moved/pictures/late.png")];
    const open = game.hold("/pictures/late.png");
    await page.evaluate((who) => {
      const { engine, assets, pictureOf } = globalThis.lab ?? {};
      if (engine === undefined || assets === undefined || pictureOf === undefined) return;
      const ref = assets.defineAsset("image", "pictures/late.png");
      const ask = {
        preloadAsset: () => assets.preloadAsset(engine, ref),
        pictureOf: async () => {
          const picture = pictureOf(engine, ref);
          await picture.ready;
          return picture.source;
        },
      };
      Object.assign(globalThis, { ask, asked: ask[who]() });
    }, first);
    await expect.poll(requests).toBe(1);
    await move(page);
    const both = page.evaluate(async (who) => {
      const { ask, asked } = globalThis as unknown as {
        ask: Record<string, () => Promise<unknown>>;
        asked: Promise<unknown>;
      };
      const other = ask[who === "preloadAsset" ? "pictureOf" : "preloadAsset"]?.();
      const [one, two] = await Promise.all([asked, other]);
      return one instanceof HTMLImageElement && one === two;
    }, first);
    // The second one asked before the file is there.
    await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    open();
    expect(await both).toBe(true);
    expect([requests(), second()]).toEqual([1, 0]);
  });
}

test("soft transparent edges are the same, preloaded or not, on a 2D canvas and with WebGL", async ({
  page,
}) => {
  const seen = await page.evaluate(async () => {
    const { engine, assets, pictureOf } = globalThis.lab ?? {};
    if (engine === undefined || assets === undefined || pictureOf === undefined) return undefined;
    const preloaded = await assets.preloadAsset(
      engine,
      assets.defineAsset("image", "pictures/soft.png"),
    );
    const picture = pictureOf(engine, assets.defineAsset("image", "pictures/soft-again.png"));
    await picture.ready;
    if (picture.source === undefined) return undefined;

    const canvas = (source: CanvasImageSource) => {
      const context = new OffscreenCanvas(4, 1).getContext("2d");
      if (context === null) throw new Error("no 2d context");
      context.fillStyle = "#204060";
      context.fillRect(0, 0, 4, 1);
      context.drawImage(source, 0, 0);
      return [...context.getImageData(0, 0, 4, 1).data];
    };
    /** The texels, for a renderer that asks for colours multiplied by their alpha, or not. */
    const webgl = (source: TexImageSource, multiplied: boolean) => {
      const gl = new OffscreenCanvas(4, 1).getContext("webgl");
      if (gl === null) throw new Error("no webgl");
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, multiplied);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
      const [target, at] = [gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0];
      gl.framebufferTexture2D(target, at, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
      const texels = new Uint8Array(16);
      gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, texels);
      return [...texels];
    };
    const look = (source: ImageBitmap | HTMLImageElement) => ({
      canvas: canvas(source),
      texels: webgl(source, false),
      multiplied: webgl(source, true),
    });
    return { preloaded: look(preloaded), direct: look(picture.source) };
  });
  expect(seen?.preloaded).toEqual(seen?.direct);
  // The colours of the file: a source whose alpha is already multiplied cannot give them.
  expect(seen?.preloaded.texels).toEqual(SOFT.flat());
});

test('assets: "release" frees a picture that is still drawn: it stays, and the next pictureOf loads again', async ({
  page,
}) => {
  await go(page, "level");
  await go(page, "next");
  expect(await drawn(page)).toEqual(COLOUR);
  await move(page);
  const requests = count("/moved/pictures/hero.png");
  expect(await isDrawnOne(page)).toBe(false);
  await expect.poll(requests).toBe(1);
  expect(await drawn(page)).toEqual(COLOUR);
});

test("two keys of one url: the release of one keeps the picture, the release of both frees it", async ({
  page,
}) => {
  const held = await page.evaluate(async () => {
    const { engine, assets, pictureOf } = globalThis.lab ?? {};
    if (engine === undefined || assets === undefined || pictureOf === undefined) return undefined;
    const ref = { kind: "image", key: "pinned", url: "pictures/hero.png" } as const;
    const scenes = engine.inject("scenes");
    const now = () => pictureOf(engine, ref);
    const has = (key: string) => engine.inject("assets").has({ ...ref, key });

    await scenes.replace("twins");
    const twins = now();
    await scenes.replace("main");
    const both = {
      free: twins !== now(),
      keys: ["image:pictures/hero.png", "hero-again"].map(has),
    };

    // Loaded outside a scene: never released.
    const pinned = await assets.preloadAsset(engine, ref);
    await scenes.replace("twins");
    const picture = now();
    await scenes.replace("main");
    const one = {
      kept: picture === now() && picture.source === pinned,
      keys: ["image:pictures/hero.png", "hero-again", "pinned"].map(has),
    };
    return { both, one };
  });
  expect(held).toEqual({
    both: { free: true, keys: [false, false] },
    one: { kept: true, keys: [false, false, true] },
  });
});

test("a file that fails: ASSETS:LOAD_FAILED over the error of pictureOf, then a new load", async ({
  page,
}) => {
  const requests = count("/pictures/late.png");
  const open = game.hold("/pictures/late.png", 404);
  const load = () =>
    page.evaluate(async () => {
      const { engine, assets } = globalThis.lab ?? {};
      if (engine === undefined || assets === undefined) return undefined;
      const ref = assets.defineAsset("image", "pictures/late.png");
      return assets.preloadAsset(engine, ref).then(
        (value) => value instanceof HTMLImageElement,
        ({ code, kind, url, cause }) => ({ code, kind, url, cause: cause?.code }),
      );
    });
  const failed = load();
  await expect.poll(requests).toBe(1);
  open();
  expect(await failed).toEqual({
    code: "ASSETS:LOAD_FAILED",
    kind: "image",
    url: "pictures/late.png",
    cause: "RENDERER:IMAGE_LOAD_FAILED",
  });
  expect(await load()).toBe(true);
  expect(requests()).toBe(2);
});

test("engine.stop() while a picture loads: the preload rejects and nothing else is thrown", async ({
  page,
}) => {
  const requests = count("/pictures/late.png");
  const open = game.hold("/pictures/late.png");
  await go(page, "level");
  const stopped = page.evaluate(async () => {
    const { engine, assets } = globalThis.lab ?? {};
    if (engine === undefined || assets === undefined) return undefined;
    const late = assets.preloadAsset(engine, assets.defineAsset("image", "pictures/late.png")).then(
      () => "loaded",
      ({ code }) => code,
    );
    await new Promise((done) => setTimeout(done, 100));
    await engine.stop();
    return late;
  });
  await expect.poll(requests).toBe(1);
  await page.evaluate(() => new Promise((done) => setTimeout(done, 200)));
  open();
  expect(await stopped).toBe("ASSETS:LOAD_FAILED");
});

test("the plugin is removed and used again while a picture loads: the new preload keeps its picture", async ({
  page,
}) => {
  const requests = count("/pictures/late.png");
  const open = game.hold("/pictures/late.png");
  const seen = page.evaluate(async () => {
    const { engine, assets, pictureOf } = globalThis.lab ?? {};
    if (engine === undefined || assets === undefined || pictureOf === undefined) return undefined;
    const ref = assets.defineAsset("image", "pictures/late.png");
    const old = assets.preloadAsset(engine, ref).then(
      () => "loaded",
      ({ message }) => message,
    );
    await engine.unuse("@gwenjs/assets");
    await engine.use(assets.createAssetsPlugin());
    const value = await assets.preloadAsset(engine, ref);
    return { old: await old, shared: value === pictureOf(engine, ref).source };
  });
  await expect.poll(requests).toBe(1);
  await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  open();
  expect(await seen).toEqual({ old: expect.stringContaining("was discarded"), shared: true });
});

for (const state of ["loaded", "still loading"] as const) {
  test(`the plugin is removed with a picture ${state}: the engine forgets it`, async ({ page }) => {
    const requests = count("/pictures/late.png");
    const open = game.hold("/pictures/late.png");
    if (state === "loaded") open();
    const seen = page.evaluate(async (loaded) => {
      const { engine, assets, pictureOf } = globalThis.lab ?? {};
      if (engine === undefined || assets === undefined || pictureOf === undefined) return undefined;
      const ref = assets.defineAsset("image", "pictures/late.png");
      const preload = assets.preloadAsset(engine, ref).then(
        () => "loaded",
        ({ message }) => message,
      );
      if (loaded) await preload;
      const picture = pictureOf(engine, ref);
      const kept = pictureOf(engine, ref) === picture;
      await engine.unuse("@gwenjs/assets");
      await picture.ready;
      return { preload: await preload, kept, after: pictureOf(engine, ref) === picture };
    }, state === "loaded");
    await expect.poll(requests).toBe(1);
    await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    open();
    const preload = state === "loaded" ? "loaded" : expect.stringContaining("was discarded");
    expect(await seen).toEqual({ preload, kept: true, after: false });
  });
}
