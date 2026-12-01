import { onCleanup, useEngine } from "@gwenjs/core";
import { definePlugin } from "@gwenjs/kit/plugin";
import type { GwenConfigIssue } from "@gwenjs/schema";
import "./augment.js";
import { cacheLocal } from "./cache.js";
import { defaultLoaders } from "./loaders.js";
import { createAssetsService } from "./service.js";
import type { AssetLoaders, AssetsOptions } from "./types.js";

const OWNER = "@gwenjs/assets";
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

/** The injected loaders on top of the defaults. A loader set to `undefined` keeps the default. */
function resolveLoaders(injected: Partial<AssetLoaders>): AssetLoaders {
  return {
    json: injected.json ?? defaultLoaders.json,
    image: injected.image ?? defaultLoaders.image,
    audio: injected.audio ?? defaultLoaders.audio,
  };
}

/** Assets plugin: one cache per engine, one `assets` service. */
export const createAssetsPlugin = definePlugin(
  { provides: ["assets"], options: { defaults: DEFAULTS, validate } },
  (options) => ({
    name: OWNER,
    setup(engine) {
      const host = useEngine("createAssetsPlugin");
      cacheLocal.get(host).loaders = resolveLoaders(options.loaders);
      engine.provide("assets", createAssetsService(host));
      onCleanup(() => cacheLocal.peek(host)?.clear());
    },
  }),
);
