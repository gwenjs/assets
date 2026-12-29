# @gwenjs/assets

Typed asset references loaded during the scene preload, cached per engine.

```sh
gwen add @gwenjs/assets
```

## Peers

| Package | Range |
|---|---|
| `@gwenjs/core` | `^1.0.0-alpha.0` |
| `@gwenjs/kit` | `^1.0.0-alpha.0` |
| `@gwenjs/renderer-core` | `^1.0.0-alpha.0` |
| `@gwenjs/schema` | `^1.0.0-alpha.0` |

## Surface

`createAssetsPlugin`, `defineAsset`, `useAsset`, `preloadAsset`, `AssetsErrorCodes`,
`GwenAssetsError`; types `AssetHandle`, `AssetLoaders`, `AssetsErrorCode`, `AssetsModuleOptions`,
`AssetsOptions`, `AssetsOptionsInput`, `AssetsRelease`, `AssetsExtensionService` (re-exported so that the root `.d.ts` is self-contained). The `./module` entry exports `default` and the type `AssetsModuleOptions`. The `./extension` entry
exports `ASSETS_EXTENSION_API`, `ASSETS_PLUGIN_NAME` and the types `AssetKindLoader`,
`AssetsExtensionService`.

The asset contract types (`AssetKind`, `AssetRef`, `AssetValue`, `AssetsService`) come from
`@gwenjs/schema`.

## Usage

```ts
import { defineScene, onEnter } from "@gwenjs/core/scene";
import { defineAsset, useAsset } from "@gwenjs/assets";

const level = defineAsset("json", new URL("./level-1.json", import.meta.url));

export const game = defineScene("game", () => {
  const data = useAsset(level);
  onEnter(() => {
    console.log(data.value);
  });
});
```

The asset loads during the scene preload; `data` is ready when `onEnter` runs. A failed load rejects
the transition with `CORE:SCENE_PRELOAD_FAILED` and an `ASSETS:` error as its cause.
An `image` ref gives the `HTMLImageElement` (type `ImageBitmap | HTMLImageElement`) that `pictureOf` of `@gwenjs/renderer-core` gives to a renderer.
Loaders are injected in code with `createAssetsPlugin({ loaders })`, or registered by an extension plugin (see Extending).

## Extending

A plugin adds a loader for a kind through `assets:extension`: it names `@gwenjs/assets` in
`requires.plugins` with `extensionApi: { major: 1, minor: 0 }`, imports only
`@gwenjs/assets/extension`, and registers `{ kind, load(url) }` in `loaders`. The API page has a
complete example.
