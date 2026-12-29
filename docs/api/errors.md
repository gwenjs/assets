# Errors

Every error of `@gwenjs/assets` is a `GwenAssetsError`. Its `code` starts with `ASSETS:`, and it carries the `kind` and the `url` of the asset. A failed scene preload wraps it: the navigation (`useScenes().replace()`) rejects with `CORE:SCENE_PRELOAD_FAILED` and the `GwenAssetsError` is its `cause`.

## Codes

### ASSETS:LOAD_FAILED {#assets-load-failed}

The request failed: a network error, or a response that is not 2xx. The message names the kind and the URL; the HTTP status appears for a non-2xx response. A picture gives no status: the `cause` is the `RENDERER:IMAGE_LOAD_FAILED` error of `pictureOf`, also for a file the browser cannot decode. A loader you inject that rejects is wrapped in this code, with your error as `cause`, unless it is already a `GwenAssetsError`.

Check the URL and the network. In Node, relative URLs need a host that resolves them.

### ASSETS:DECODE_FAILED {#assets-decode-failed}

The body was fetched but could not be turned into a value: invalid JSON, or an audio file the host cannot decode. The parse or decode error is the `cause`.

Check that the file matches the kind given to `defineAsset`.

### ASSETS:LOADER_UNAVAILABLE {#assets-loader-unavailable}

The host has no `fetch`, `Image` or `OfflineAudioContext`, and no injected loader replaces it. A kind with no registered loader gives the same code, and so does an image in a build that holds no picture loader: no code calls `defineAsset("image", ...)`, or the config sets `assetsPictures: false`. See [Pictures](./index.md#pictures).

Run where the API exists, or inject a loader with `createAssetsPlugin({ loaders })`. See [headless audio](./index.md#headless-audio).

### ASSETS:NOT_LOADED {#assets-not-loaded}

`AssetHandle.value` or `AssetsService.get` was read before the asset finished loading, or after the cache was cleared.

Read the asset after the scene preload, for example in `onEnter`.

### ASSETS:FEATURE_DISABLED {#assets-feature-disabled}

Dev only. `useAsset` ran in a build that has the feature `scenePreload` off: `features: { scenePreload: false }` in `gwen.config.ts`. The asset could never load. A production build with a use of `useAsset` fails earlier, with `VITE:FEATURE_OFF`.

Set `features.scenePreload = true` in `gwen.config.ts`, or remove the key: a use of `useAsset` turns the feature on.
