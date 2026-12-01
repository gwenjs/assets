import type { GwenPluginProvidedKeys } from "@gwenjs/kit/plugin";
import type { AssetRef, AssetsService, GwenProvides } from "@gwenjs/schema";
import { expectTypeOf, test } from "vitest";
import { defineAsset } from "../../src/asset-ref.js";
import type { createAssetsPlugin } from "../../src/plugin.js";

test("assets is the only provided key and its type is the schema contract", () => {
  expectTypeOf<GwenPluginProvidedKeys<typeof createAssetsPlugin>>().toEqualTypeOf<"assets">();
  expectTypeOf<GwenProvides["assets"]>().toEqualTypeOf<AssetsService>();
});

test("a ref keeps its kind, so an audio ref is not an image ref", () => {
  expectTypeOf(defineAsset("audio", "/a.ogg")).toEqualTypeOf<AssetRef<"audio">>();
  expectTypeOf<AssetRef<"audio">>().not.toEqualTypeOf<AssetRef<"image">>();
});
