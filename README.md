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

The bodies are inert until the behaviour PRs land.
