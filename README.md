# @gwenjs/assets

Typed asset references loaded during the scene preload, cached per engine.

```sh
gwen add assets
```

## Peers

| Package | Range |
|---|---|
| `@gwenjs/core` | `^1.0.0-alpha.0` |
| `@gwenjs/kit` | `^1.0.0-alpha.0` |
| `@gwenjs/schema` | `^0.1.1` |

## Surface

`createAssetsPlugin`, `defineAsset`, `useAsset`, `preloadAsset`, `AssetsErrorCodes`,
`GwenAssetsError`; types `AssetHandle`, `AssetLoaders`, `AssetsErrorCode`, `AssetsModuleOptions`,
`AssetsOptions`, `AssetsOptionsInput`. The `./module` entry exports `default`.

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
Loaders are injected only in code: `createAssetsPlugin({ loaders })`.
