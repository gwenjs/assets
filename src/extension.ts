import type { ExtensionRegistry } from "@gwenjs/kit/plugin";
import type { AssetKind, GwenExtensionService } from "@gwenjs/schema";

/** Version of the extension surface of `@gwenjs/assets`. It is not the package version. */
export const ASSETS_EXTENSION_API = Object.freeze({ major: 1, minor: 0 } as const);

/** The runtime name of the assets plugin: what an extension writes in `requires.plugins`. */
export const ASSETS_PLUGIN_NAME = "@gwenjs/assets" as const;

/** A loader an extension contributes for one kind. It reads the globals it needs inside the call. */
export interface AssetKindLoader {
  /** The kind it loads: a built-in kind or any other string. */
  readonly kind: AssetKind;
  /** Loads `url`. A rejection fails that one asset; it never disposes the registration. */
  load(url: string): Promise<unknown>;
}

/** The `assets:extension` service. Extensions register loaders; nothing else of the base is open. */
export interface AssetsExtensionService extends GwenExtensionService {
  /** Loaders by kind. When two registrations name one kind, the last registered wins. */
  readonly loaders: ExtensionRegistry<AssetKindLoader>;
}

// Inline, not in augment.ts: the d.ts of this entry carries it, so a program that imports only
// `@gwenjs/assets/extension` sees the service key and the plugin name.
declare module "@gwenjs/schema" {
  interface GwenProvides {
    "assets:extension": AssetsExtensionService;
  }
  interface GwenPluginRegistry {
    "@gwenjs/assets": { readonly extensionApi: { readonly major: 1; readonly minor: 0 } };
  }
}
