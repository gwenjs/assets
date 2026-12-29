import { defineAsset } from "@gwenjs/assets";

// No slash first: a test moves the base of the page, so that a second load is a second request.
export const HERO = defineAsset("image", "pictures/hero.png");
/** The same file under another key. */
export const HERO_AGAIN = { kind: "image", key: "hero-again", url: HERO.url } as const;
