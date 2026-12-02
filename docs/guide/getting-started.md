# Getting started

```sh
gwen add @gwenjs/assets
```

Declare the assets a scene needs in its factory. They load during the scene preload, so every handle is ready when `onEnter` runs.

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

If an asset fails to load, the transition is rejected with `CORE:SCENE_PRELOAD_FAILED`, the `ASSETS:` error is its `cause`, and the previous scene keeps running. See [errors](../api/errors.md).

Preload progress is published on the core hook `scene:preload:progress`, from `0` to `1`.
