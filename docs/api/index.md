# API

`@gwenjs/assets` loads the assets a scene needs during the scene preload, caches them per engine, and gives the scene typed handles that are ready when `onEnter` runs.

```ts
import { createAssetsPlugin, defineAsset, preloadAsset, useAsset } from "@gwenjs/assets";
```

The asset contract types (`AssetKind`, `AssetRef`, `AssetValue`, `AssetsService`) come from `@gwenjs/schema`.

## defineAsset

```ts
defineAsset<K extends AssetKind>(kind: K, url: string | URL): AssetRef<K>
```

Describes one asset. It returns a frozen `{ kind, url, key }` where `key` is `` `${kind}:${url}` ``. It performs no I/O, reads no engine and validates nothing. A `URL` instance is turned into text with `String()`.

The built-in kinds are `"image"` (`HTMLImageElement`, see [Pictures](#pictures)), `"audio"` (`AudioBuffer`) and `"json"` (`unknown`).

## useAsset

```ts
useAsset<K extends AssetKind>(ref: AssetRef<K>): AssetHandle<K>
```

Call it inside a `defineScene` factory. It registers one `onPreload` callback. When the scene is the target of a transition, the asset loads through the cache of the engine that runs the transition, and the preload progress reports one task per `ref.key`.

The factory runs once, for all engines, so `useAsset` never reads an engine when it is called. The handle reads the engine that is current when you use it.

Outside a scene factory it throws `GwenContextError` `CORE:OUTSIDE_SCENE_CONTEXT`.

## AssetHandle

| Member | Behaviour |
|---|---|
| `ref` | The `AssetRef` given to `useAsset`. |
| `ready` | `false` before the preload settled, and `false` when no engine is current. It never throws. |
| `value` | The loaded value. It throws `ASSETS:NOT_LOADED` before the preload settled, and `CORE:OUTSIDE_ENGINE_CONTEXT` when no engine is current. |

Read `value` in `onEnter`, in a system or in an actor, where the engine is current. After an `await`, read it first and keep the result.

## Preload

A scene that calls `useAsset` three times starts three loads in parallel. The same ref used by two scenes, or twice in one scene, is loaded once per engine. Two engines never share a cache.

If one load fails, the transition is rejected with `CORE:SCENE_PRELOAD_FAILED`. The `cause` is the `GwenAssetsError` of the asset: it carries `kind` and `url`. The previous scene keeps running. The failed entry is removed, so the next navigation to the scene retries it. Assets that loaded stay cached. This package never writes to `engine.errors`: core emits its own warning for the failed transition.

## createAssetsPlugin

```ts
createAssetsPlugin(options?: { loaders?: Partial<AssetLoaders> }): GwenPlugin
```

Installs the cache and provides the `assets` and `assets:extension` services. `loaders` replaces the default loader of a kind. A value that is not a function rejects `use()` with `CORE:PLUGIN_OPTIONS_INVALID`.

Loaders are functions, so they cannot come from `gwen.config.ts`. Call `createAssetsPlugin({ loaders })` from a local plugin file or from a test, or install an extension plugin that registers a loader (see [Extension](#extension)).

`stop()` and `unuse` clear the cache. The engine forgets each [picture](#pictures), and an `ImageBitmap` that a loader of the game made gets `close()`.

## Pictures

An `image` ref loads with `pictureOf` of `@gwenjs/renderer-core`. The engine owns the picture, and `value` is its `HTMLImageElement`. The type is `ImageBitmap | HTMLImageElement`, because a loader of the game may give a bitmap: test `value instanceof HTMLImageElement` before you read `naturalWidth`. A renderer that calls `pictureOf` with the same url draws the same element: one object and one load, whoever asks first. A soft transparent edge looks the same, preloaded or not.

To free a picture is to make the engine forget its url: the next use loads it again. What already draws the picture keeps it. While another key of the cache holds the same url, the engine keeps it.

For an `ImageBitmap`, give your own loader with `createAssetsPlugin({ loaders: { image } })` or the [extension](#extension) service:

```ts
loaders.register("game:bitmaps", {
  kind: "image",
  load: async (url) => createImageBitmap(await (await fetch(url)).blob()),
});
```

Such a bitmap is for the game alone: `pictureOf` does not see it, a renderer loads the file again, and this package closes it when it is freed.

The code of pictures is the build feature `assetsPictures`. A call of `defineAsset("image", ...)` turns it on, and so does a call whose kind the build cannot read. A game with sounds and JSON only has 0 byte of it. The code stays in the build when the game gives its own image loader: `assetsPictures: false` with a `defineAsset("image", ...)` that the build reads is the build error `VITE:FEATURE_OFF`.

Write `features: { assetsPictures: true }` in `gwen.config.ts` when no code of the game calls `defineAsset("image", ...)`, for example when every picture ref comes from a plugin that makes it by hand. The built game would reject such a ref with `ASSETS:LOADER_UNAVAILABLE`. `gwen dev` loads it, and warns once for each url.

## Release per scene

```ts
defineScene("level-1", factory, { assets: "release" }); // or "keep", the default
// gwen.config.ts, with import assets from "@gwenjs/assets/module":
// modules: [assets({ release: "release" })] is the default of the scenes without the option
```

`AssetsRelease` is `"keep" | "release"`. A scene holds each asset its `useAsset` calls name, while it is live or asleep (`keepAlive`). Once a navigation ends, an asset that no scene holds is freed (see [Pictures](#pictures)) when every scene that held it is `release`; the next entry loads it again. A `keep` scene pins the asset until the engine stops. `preloadAsset` pins it too. A failed navigation frees nothing of the scene it rolls back to. The build feature `assetsRelease` is on only when a scene or the module default sets `"release"`: a game without it has 0 byte of it. Any other value of `release` in `assets({ ... })` fails the build with `APP:CONFIG_INVALID`.

## AssetsService

`engine.inject("assets")` returns `{ has(ref), get(ref) }`. `has` is `false` until the asset is loaded. `get` throws `ASSETS:NOT_LOADED` instead of returning `undefined`. Other plugins, such as audio, read assets through this contract.

## preloadAsset

```ts
preloadAsset<K extends AssetKind>(engine: GwenPluginEngine, ref: AssetRef<K>): Promise<AssetValue<K>>
```

Loads `ref` through the cache of `engine` without a scene. It rejects `CORE:PLUGIN_NOT_FOUND` when the plugin is not installed on that engine.

## Default loaders

| Kind | Needs | Without it |
|---|---|---|
| `json` | global `fetch` | `ASSETS:LOADER_UNAVAILABLE` |
| `image` | `Image`, and the feature `assetsPictures` | `ASSETS:LOADER_UNAVAILABLE` |
| `audio` | `fetch`, `OfflineAudioContext` | `ASSETS:LOADER_UNAVAILABLE` |

`json` uses no DOM API: it runs in headless Node. The `audio` loader decodes with an `OfflineAudioContext`, never a live `AudioContext`, so there is no autoplay lock.

In Node, `fetch` needs absolute URLs, for example `new URL("./level.json", import.meta.url).href`.

## Headless audio

The default `audio` loader is strict: with no `OfflineAudioContext` a scene that uses an audio ref fails its preload. A headless host injects a stub loader:

```ts
class SilentAudioBuffer implements AudioBuffer {
  readonly length = 1;
  readonly duration = 1;
  readonly numberOfChannels = 1;
  readonly sampleRate = 44100;
  getChannelData(): Float32Array<ArrayBuffer> {
    return new Float32Array(1);
  }
  copyFromChannel(): void {}
  copyToChannel(): void {}
}

createAssetsPlugin({ loaders: { audio: async () => new SilentAudioBuffer() } });
```

`@gwenjs/audio` is `unavailable` in such a host and never reads the buffer.

## Extension

`@gwenjs/assets/extension` is the surface another plugin builds on: the extension API version, the plugin name, the `assets:extension` service and its loader registry. Nothing else of this package is an extension point.

```ts
import { onCleanup } from "@gwenjs/core";
import { definePlugin } from "@gwenjs/kit/plugin";
import type { AssetKindLoader } from "@gwenjs/assets/extension";

const meshLoader: AssetKindLoader = {
  kind: "mesh",
  load: async (url) => (await fetch(url)).arrayBuffer(),
};

export const MeshLoaderPlugin = definePlugin({ provides: [] }, () => ({
  name: "gwen-mesh-loader",
  requires: { plugins: [{ name: "@gwenjs/assets", extensionApi: { major: 1, minor: 0 } }] },
  setup(engine) {
    const { loaders } = engine.inject("assets:extension");
    onCleanup(loaders.register("gwen-mesh-loader", meshLoader));
  },
}));
```

Declare `@gwenjs/assets` in `peerDependencies` with a semver range, import only `@gwenjs/assets/extension`, and write the extension API as literals, as above.

| Export | Meaning |
|---|---|
| `ASSETS_EXTENSION_API` | `{ major: 1, minor: 0 }`. A minor bump adds to the surface, a major bump breaks it. |
| `ASSETS_PLUGIN_NAME` | `"@gwenjs/assets"`, the name an extension writes in `requires.plugins`. |
| `AssetsExtensionService` | The `assets:extension` service: `extensionApi`, `registrations` and `loaders`. |
| `AssetKindLoader` | `{ kind, load(url) }`: what an extension registers. |

Rules:

- The first loader found is, in order, the one injected with `createAssetsPlugin({ loaders })`, then the last registered one for the kind, then the default.
- A loader that rejects fails that one asset with `ASSETS:LOAD_FAILED` and the original error as `cause`. It stays registered.
- A registration is yours to dispose: pass the disposer to `onCleanup`. `registrations` is `0` when none is left.
- Loaders registered after an asset is cached do not reload it.
- `engine.use` of an extension built for a higher minor, or another major, rejects `CORE:PLUGIN_EXTENSION_API_MISMATCH`. Removing `@gwenjs/assets` while an extension is installed rejects `CORE:PLUGIN_IN_USE`.
