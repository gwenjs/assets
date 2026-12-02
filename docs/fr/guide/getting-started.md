# Démarrage

```sh
gwen add @gwenjs/assets
```

Déclarez dans la factory d'une scène les assets dont elle a besoin. Ils se chargent pendant le préchargement de la scène : chaque handle est prêt quand `onEnter` s'exécute.

```ts
import { defineScene, onEnter } from "@gwenjs/core/scene";
import { defineAsset, useAsset } from "@gwenjs/assets";

const levelData = defineAsset("json", new URL("./level-1.json", import.meta.url));
const heroSprite = defineAsset("image", new URL("./hero.png", import.meta.url));

export const level1 = defineScene("level-1", () => {
  const level = useAsset(levelData);
  const hero = useAsset(heroSprite);

  onEnter(() => {
    console.log(level.value, hero.value);
  });
});
```

Si un asset échoue, la transition est rejetée avec `CORE:SCENE_PRELOAD_FAILED`, l'erreur `ASSETS:` en est la `cause`, et la scène précédente continue de tourner. Voir les [erreurs](../api/errors.md).

La progression du préchargement est publiée sur le hook du cœur `scene:preload:progress`, de `0` à `1`.
