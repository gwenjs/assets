import { onCleanup } from "#gwen/core";
import type { GwenEngine } from "#gwen/core";
import type { GwenPlugin } from "@gwenjs/schema";
import { definePlugin } from "@gwenjs/kit/plugin";
import { expect } from "vitest";
import type { AssetKindLoader, AssetsExtensionService } from "../../src/extension.js";

/** The `assets:extension` service of `engine`. Absent is a failed assertion, never a throw. */
export function extensionOf(engine: GwenEngine): AssetsExtensionService {
  const service = engine.tryInject("assets:extension");
  expect(service !== undefined, "assets:extension is provided").toBe(true);
  if (service === undefined) throw new Error("unreachable");
  return service;
}

/** A loader that resolves `value` and records every url it was called with. */
export function stubLoader(
  kind: string,
  value: unknown,
): AssetKindLoader & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    kind,
    calls,
    async load(url) {
      calls.push(url);
      return value;
    },
  };
}

/**
 * An extension of assets as a community author writes it (ticket C6): the base is named by the
 * object form with literals, the loaders are registered in `setup` and disposed by `onCleanup`.
 * `minor` is the minor of the extension API the extension was built for.
 */
export function loaderExtension(
  name: string,
  loaders: readonly AssetKindLoader[],
  minor = 0,
): GwenPlugin {
  const create = definePlugin({ provides: [] }, () => ({
    name,
    requires: { plugins: [{ name: "@gwenjs/assets", extensionApi: { major: 1, minor } }] },
    setup(engine) {
      const service = engine.inject("assets:extension");
      for (const loader of loaders) onCleanup(service.loaders.register(name, loader));
    },
  }));
  return create();
}
