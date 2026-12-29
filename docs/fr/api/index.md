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

Les types intégrés sont `"image"` (`HTMLImageElement`, voir [Images](#images)), `"audio"` (`AudioBuffer`) et `"json"` (`unknown`).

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

Si un chargement échoue, la transition est rejetée avec `CORE:SCENE_PRELOAD_FAILED`. La `cause` est la `GwenAssetsError` de l'asset : elle porte `kind` et `url`. La scène précédente continue de tourner. L'entrée en échec est retirée : la prochaine navigation vers la scène la retente. Les assets déjà chargés restent en cache. Ce paquet n'écrit jamais dans `engine.errors` : le cœur émet son propre avertissement pour la transition échouée.

## createAssetsPlugin

```ts
createAssetsPlugin(options?: { loaders?: Partial<AssetLoaders> }): GwenPlugin
```

Installe le cache et fournit les services `assets` et `assets:extension`. `loaders` remplace le loader par défaut d'un type. Une valeur qui n'est pas une fonction rejette `use()` avec `CORE:PLUGIN_OPTIONS_INVALID`.

Les loaders sont des fonctions : ils ne peuvent pas venir de `gwen.config.ts`. Appelez `createAssetsPlugin({ loaders })` depuis un fichier de plugin local ou depuis un test, ou installez un plugin d'extension qui enregistre un loader (voir [Extension](#extension)).

`stop()` et `unuse` vident le cache. Le moteur oublie chaque [image](#images), et un `ImageBitmap` créé par un loader du jeu reçoit `close()`.

## Images

Une ref `image` se charge avec `pictureOf` de `@gwenjs/renderer-core`. L'image appartient au moteur, et `value` est son `HTMLImageElement`. Le type est `ImageBitmap | HTMLImageElement`, car un loader du jeu peut donner un bitmap : testez `value instanceof HTMLImageElement` avant de lire `naturalWidth`. Un renderer qui appelle `pictureOf` avec la même url dessine le même élément : un seul objet et un seul chargement, quel que soit le premier à demander. Un bord transparent doux a le même rendu, préchargé ou non.

Libérer une image, c'est faire oublier son url au moteur : l'usage suivant la recharge. Ce qui dessine déjà l'image la garde. Tant qu'une autre clé du cache tient la même url, le moteur la garde.

Pour un `ImageBitmap`, donnez votre propre loader avec `createAssetsPlugin({ loaders: { image } })` ou le service d'[extension](#extension) :

```ts
loaders.register("game:bitmaps", {
  kind: "image",
  load: async (url) => createImageBitmap(await (await fetch(url)).blob()),
});
```

Ce bitmap est pour le jeu seul : `pictureOf` ne le voit pas, un renderer recharge le fichier, et ce package le ferme quand il est libéré.

Le code des images est la feature de build `assetsPictures`. Un appel de `defineAsset("image", ...)` l'active, tout comme un appel dont le build ne peut pas lire le type. Un jeu qui n'a que des sons et du JSON n'en a aucun octet. Ce code reste dans le build quand le jeu donne son propre loader d'images : `assetsPictures: false` avec un `defineAsset("image", ...)` que le build lit est l'erreur de build `VITE:FEATURE_OFF`.

Écrivez `features: { assetsPictures: true }` dans `gwen.config.ts` quand aucun code du jeu n'appelle `defineAsset("image", ...)`, par exemple quand chaque ref d'image vient d'un plugin qui la fait à la main. Le jeu construit rejetterait cette ref avec `ASSETS:LOADER_UNAVAILABLE`. `gwen dev` la charge, et avertit une fois par url.

## Libération par scène

```ts
defineScene("level-1", factory, { assets: "release" }); // ou "keep", le défaut
// gwen.config.ts, avec import assets from "@gwenjs/assets/module" :
// modules: [assets({ release: "release" })] est le défaut des scènes sans l'option
```

`AssetsRelease` vaut `"keep" | "release"`. Une scène tient chaque asset de ses `useAsset` tant qu'elle est active ou endormie (`keepAlive`). À la fin d'une navigation, un asset qu'aucune scène ne tient est libéré (voir [Images](#images)) si toutes les scènes qui l'ont tenu sont `release` ; l'entrée suivante le recharge. Une scène `keep` le garde jusqu'à l'arrêt du moteur. `preloadAsset` le garde aussi. Une navigation échouée ne libère rien de la scène où elle revient. La feature de build `assetsRelease` n'est active que si une scène ou le défaut du module met `"release"` : un jeu sans elle n'en a aucun octet. Toute autre valeur de `release` dans `assets({ ... })` fait échouer le build avec `APP:CONFIG_INVALID`.

## AssetsService

`engine.inject("assets")` retourne `{ has(ref), get(ref) }`. `has` vaut `false` tant que l'asset n'est pas chargé. `get` lève `ASSETS:NOT_LOADED` au lieu de retourner `undefined`. Les autres plugins, comme l'audio, lisent les assets par ce contrat.

## preloadAsset

```ts
preloadAsset<K extends AssetKind>(engine: GwenPluginEngine, ref: AssetRef<K>): Promise<AssetValue<K>>
```

Charge `ref` dans le cache de `engine` sans scène. Rejette `CORE:PLUGIN_NOT_FOUND` si le plugin n'est pas installé sur ce moteur.

## Loaders par défaut

| Type | Requiert | Sans lui |
|---|---|---|
| `json` | `fetch` global | `ASSETS:LOADER_UNAVAILABLE` |
| `image` | `Image`, et la feature `assetsPictures` | `ASSETS:LOADER_UNAVAILABLE` |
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

## Extension

`@gwenjs/assets/extension` est la surface sur laquelle un autre plugin s'appuie : la version de l'API d'extension, le nom du plugin, le service `assets:extension` et son registre de loaders. Rien d'autre dans ce paquet n'est un point d'extension.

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

Déclarez `@gwenjs/assets` dans `peerDependencies` avec une plage semver, n'importez que `@gwenjs/assets/extension`, et écrivez la version de l'API d'extension en littéraux, comme ci-dessus.

| Export | Sens |
|---|---|
| `ASSETS_EXTENSION_API` | `{ major: 1, minor: 0 }`. Un minor ajoute à la surface, un major la casse. |
| `ASSETS_PLUGIN_NAME` | `"@gwenjs/assets"`, le nom qu'une extension écrit dans `requires.plugins`. |
| `AssetsExtensionService` | Le service `assets:extension` : `extensionApi`, `registrations` et `loaders`. |
| `AssetKindLoader` | `{ kind, load(url) }` : ce qu'une extension enregistre. |

Règles :

- Le loader utilisé est, dans l'ordre, celui injecté par `createAssetsPlugin({ loaders })`, puis le dernier enregistré pour ce type, puis celui par défaut.
- Un loader qui rejette fait échouer cet asset avec `ASSETS:LOAD_FAILED` et l'erreur d'origine en `cause`. Il reste enregistré.
- Une inscription se libère de votre côté : passez son disposer à `onCleanup`. `registrations` vaut `0` quand il n'en reste aucune.
- Un loader enregistré après la mise en cache d'un asset ne le recharge pas.
- `engine.use` d'une extension construite pour un minor plus haut, ou un autre major, rejette `CORE:PLUGIN_EXTENSION_API_MISMATCH`. Retirer `@gwenjs/assets` tant qu'une extension est installée rejette `CORE:PLUGIN_IN_USE`.
