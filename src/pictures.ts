import type { AssetRef, GwenPluginEngine } from "@gwenjs/schema";
import { unavailable } from "./loaders.js";

declare const __GWEN_ASSETS_PICTURES__: boolean | undefined;

type OfPicture<R> = (engine: GwenPluginEngine, ref: AssetRef<"image">) => R;

/** `forgetPicture`, once a picture was loaded. The same function for every engine. */
let forget: OfPicture<void> | undefined;

/**
 * The pictures that the engine owns: a renderer that calls `pictureOf` with the same url draws the
 * same one. Undefined when the build feature `assetsPictures` is off; with no define it is on.
 *
 * The `import()` keeps the loader out of the entry of a game, and plain Node can import this
 * package: `@gwenjs/renderer-core` holds `#gwen` entries that only Vite resolves. It is inside the
 * condition, and its names are read at once, so that a bundler drops the rest.
 */
export const pictures = (
  typeof __GWEN_ASSETS_PICTURES__ !== "undefined" ? __GWEN_ASSETS_PICTURES__ : true
)
  ? {
      async load(engine: GwenPluginEngine, { key, url }: AssetRef): Promise<unknown> {
        if (typeof Image !== "function") throw unavailable("image", url, "Image is not available");
        const { forgetPicture, pictureOf } = await import("./renderer.js");
        forget = forgetPicture;
        const picture = pictureOf(engine, { kind: "image", key, url });
        await picture.ready;
        return picture.source;
      },
      /** The engine drops the url. Who draws the picture keeps it. */
      free(engine: GwenPluginEngine, { key, url }: AssetRef): void {
        forget?.(engine, { kind: "image", key, url });
      },
    }
  : undefined;
