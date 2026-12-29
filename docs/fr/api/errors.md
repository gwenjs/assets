# Erreurs

Toute erreur de `@gwenjs/assets` est une `GwenAssetsError`. Son `code` commence par `ASSETS:`, et elle porte le `kind` et l'`url` de l'asset. Un préchargement de scène en échec l'enveloppe : la navigation (`useScenes().replace()`) rejette avec `CORE:SCENE_PRELOAD_FAILED` et la `GwenAssetsError` en est la `cause`.

## Codes

### ASSETS:LOAD_FAILED {#assets-load-failed}

La requête a échoué : erreur réseau, ou réponse qui n'est pas 2xx. Le message nomme le type et l'URL ; le statut HTTP apparaît pour une réponse qui n'est pas 2xx. Une image ne donne pas de statut : la `cause` est l'erreur `RENDERER:IMAGE_LOAD_FAILED` de `pictureOf`, aussi pour un fichier que le navigateur ne décode pas. Un loader injecté qui rejette est enveloppé dans ce code, votre erreur en `cause`, sauf si elle est déjà une `GwenAssetsError`.

Vérifiez l'URL et le réseau. Sous Node, les URL relatives exigent un hôte qui les résout.

### ASSETS:DECODE_FAILED {#assets-decode-failed}

Le corps a été récupéré mais n'a pas pu devenir une valeur : JSON invalide, ou audio que l'hôte ne décode pas. L'erreur d'analyse ou de décodage est la `cause`.

Vérifiez que le fichier correspond au type donné à `defineAsset`.

### ASSETS:LOADER_UNAVAILABLE {#assets-loader-unavailable}

L'hôte n'a ni `fetch`, ni `Image`, ni `OfflineAudioContext`, et aucun loader injecté ne le remplace. Un type sans loader enregistré donne le même code, tout comme une image dans un build sans chargeur d'images : aucun code n'appelle `defineAsset("image", ...)`, ou la config met `assetsPictures: false`. Voir [Images](./index.md#images).

Exécutez là où l'API existe, ou injectez un loader avec `createAssetsPlugin({ loaders })`. Voir [audio sans interface](./index.md#audio-sans-interface).

### ASSETS:NOT_LOADED {#assets-not-loaded}

`AssetHandle.value` ou `AssetsService.get` a été lu avant la fin du chargement de l'asset, ou après le vidage du cache.

Lisez l'asset après le préchargement de la scène, par exemple dans `onEnter`.

### ASSETS:FEATURE_DISABLED {#assets-feature-disabled}

Dev uniquement. `useAsset` a tourné dans un build où la fonctionnalité `scenePreload` est coupée : `features: { scenePreload: false }` dans `gwen.config.ts`. L'asset ne pourrait jamais charger. Un build de production qui utilise `useAsset` échoue plus tôt, avec `VITE:FEATURE_OFF`.

Mettez `features.scenePreload = true` dans `gwen.config.ts`, ou retirez la clé : un usage de `useAsset` active la fonctionnalité.
