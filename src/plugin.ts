import { onCleanup, useEngine } from "#gwen/core";
import { featureDisabled } from "@gwenjs/kit";
import { createExtensionRegistry, definePlugin } from "@gwenjs/kit/plugin";
import type { GwenConfigIssue } from "@gwenjs/schema";
import { cacheLocal, LOADERS } from "./cache.js";
import { ASSETS_EXTENSION_API, ASSETS_PLUGIN_NAME, type AssetKindLoader } from "./extension.js";
import { RELEASE, watchRelease } from "./release.js";
import { createAssetsService } from "./service.js";
import type { AssetsOptions } from "./types.js";

const OWNER = ASSETS_PLUGIN_NAME;
const KINDS = ["json", "image", "audio"] as const;
const DEFAULTS: AssetsOptions = { loaders: Object.freeze({}) };

function describe(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "object") return "object";
  return `${typeof value} ${String(value)}`;
}

function validate(options: Readonly<AssetsOptions>): readonly GwenConfigIssue[] {
  const loaders: unknown = options.loaders;
  if (typeof loaders !== "object" || loaders === null || Array.isArray(loaders)) {
    return [
      {
        path: "loaders",
        expected: "an object of loader functions",
        received: describe(loaders),
        owner: OWNER,
      },
    ];
  }
  const issues: GwenConfigIssue[] = [];
  for (const kind of KINDS) {
    const loader: unknown = Reflect.get(loaders, kind);
    if (loader !== undefined && typeof loader !== "function") {
      issues.push({
        path: `loaders.${kind}`,
        expected: "a function",
        received: describe(loader),
        owner: OWNER,
      });
    }
  }
  return issues;
}

/** Assets plugin: one cache per engine, provides the `assets` and `assets:extension` services. */
export const createAssetsPlugin = definePlugin(
  {
    provides: ["assets", "assets:extension"],
    extensionApi: ASSETS_EXTENSION_API,
    options: { defaults: DEFAULTS, validate },
  },
  (options) => ({
    name: OWNER,
    setup(engine) {
      const host = useEngine("createAssetsPlugin");
      const cache = cacheLocal.get(host);
      const loaders = createExtensionRegistry<AssetKindLoader>({ name: LOADERS });
      cache.loaders = options.loaders;
      cache.registry = loaders;
      engine.provide("assets", createAssetsService(host));
      engine.provide("assets:extension", {
        extensionApi: ASSETS_EXTENSION_API,
        get registrations() {
          return loaders.size;
        },
        loaders,
      });
      onCleanup(() => cacheLocal.peek(host)?.clear());
      if (RELEASE) watchRelease(host, options.release);
      else if (__GWEN_DEV__ && options.release === "release") {
        throw featureDisabled("ASSETS", "assetsRelease", "assets.release");
      }
    },
  }),
);
