# API

`@gwenjs/assets` charge les assets dont une scène a besoin pendant le préchargement de la scène, les met en cache par moteur, et donne à la scène des handles typés prêts quand `onEnter` s'exécute.

```ts
import { createAssetsPlugin, defineAsset, preloadAsset, useAsset } from "@gwenjs/assets";
```

Les types du contrat (`AssetKind`, `AssetRef`, `AssetValue`, `AssetsService`) viennent de `@gwenjs/schema`.

## defineAsset

```ts
defineAsset<K extends AssetKind>(kind: K, url: string | URL): AssetRef<K>
```

Décrit un asset. Retourne un `{ kind, url, key }` gelé où `key` vaut `` `${kind}:${url}` ``. Aucune E/S, aucun moteur lu, aucune validation. Une instance `URL` est convertie avec `String()`.

Les types intégrés sont `"image"` (`ImageBitmap`), `"audio"` (`AudioBuffer`) et `"json"` (`unknown`).

## useAsset

```ts
useAsset<K extends AssetKind>(ref: AssetRef<K>): AssetHandle<K>
```

À appeler dans une factory `defineScene`. Enregistre un callback `onPreload`. Quand la scène est la cible d'une transition, l'asset se charge dans le cache du moteur qui exécute la transition, et la progression du préchargement compte une tâche par `ref.key`.

La factory s'exécute une fois pour tous les moteurs : `useAsset` ne lit jamais de moteur à l'appel. Le handle lit le moteur courant au moment où vous l'utilisez.

Hors d'une factory de scène, il lève `GwenContextError` `CORE:OUTSIDE_SCENE_CONTEXT`.

## AssetHandle

| Membre | Comportement |
|---|---|
| `ref` | L'`AssetRef` donné à `useAsset`. |
| `ready` | `false` avant la fin du préchargement, et `false` sans moteur courant. Ne lève jamais. |
| `value` | La valeur chargée. Lève `ASSETS:NOT_LOADED` avant la fin du préchargement, et `CORE:OUTSIDE_ENGINE_CONTEXT` sans moteur courant. |

Lisez `value` dans `onEnter`, dans un système ou dans un acteur, là où le moteur est courant. Après un `await`, lisez-le d'abord et gardez le résultat.

## Préchargement

Une scène qui appelle `useAsset` trois fois lance trois chargements en parallèle. Une même ref utilisée par deux scènes, ou deux fois dans une scène, se charge une fois par moteur. Deux moteurs ne partagent jamais de cache.

Si un chargement échoue, la transition est rejetée avec `CORE:SCENE_PRELOAD_FAILED`. La `cause` est la `GwenAssetsError` de l'asset : elle porte `kind` et `url`. La scène précédente continue de tourner. L'entrée en échec est retirée : le prochain `send()` la retente. Les assets déjà chargés restent en cache. Ce paquet n'écrit jamais dans `engine.errors` : le cœur émet son propre avertissement pour la transition échouée.

## createAssetsPlugin

```ts
createAssetsPlugin(options?: { loaders?: Partial<AssetLoaders> }): GwenPlugin
```

Installe le cache et fournit le service `assets`. `loaders` remplace le loader par défaut d'un type. Une valeur qui n'est pas une fonction rejette `use()` avec `CORE:PLUGIN_OPTIONS_INVALID`.

Les loaders sont des fonctions : ils ne peuvent pas venir de `gwen.config.ts`. Appelez `createAssetsPlugin({ loaders })` depuis un fichier de plugin local ou depuis un test.

`stop()` et `unuse` vident le cache et appellent `close()` sur chaque `ImageBitmap` en cache.

## AssetsService

`engine.inject("assets")` retourne `{ has(ref), get(ref) }`. `has` vaut `false` tant que l'asset n'est pas chargé. `get` lève `ASSETS:NOT_LOADED` au lieu de retourner `undefined`. Les autres plugins, comme l'audio, lisent les assets par ce contrat.

## preloadAsset

```ts
preloadAsset<K extends AssetKind>(engine: GwenEngine, ref: AssetRef<K>): Promise<AssetValue<K>>
```

Charge `ref` dans le cache de `engine` sans scène. Rejette `CORE:PLUGIN_NOT_FOUND` si le plugin n'est pas installé sur ce moteur.

## Loaders par défaut

| Type | Requiert | Sans lui |
|---|---|---|
| `json` | `fetch` global | `ASSETS:LOADER_UNAVAILABLE` |
| `image` | `fetch`, `createImageBitmap` | `ASSETS:LOADER_UNAVAILABLE` |
| `audio` | `fetch`, `OfflineAudioContext` | `ASSETS:LOADER_UNAVAILABLE` |

`json` n'utilise aucune API DOM : il tourne en Node sans interface. Le loader `audio` décode avec un `OfflineAudioContext`, jamais un `AudioContext` vivant : pas de blocage d'autoplay.

Sous Node, `fetch` exige des URL absolues, par exemple `new URL("./level.json", import.meta.url).href`.

## Audio sans interface

Le loader `audio` par défaut est strict : sans `OfflineAudioContext`, une scène qui utilise une ref audio échoue à son préchargement. Un hôte sans interface injecte un loader factice :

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

`@gwenjs/audio` est `unavailable` dans un tel hôte et ne lit jamais le buffer.
