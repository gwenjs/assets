import { GwenError } from "@gwenjs/schema";
import type { AssetKind } from "@gwenjs/schema";

/** Error codes of the assets plugin. */
export const AssetsErrorCodes = {
  LOAD_FAILED: "ASSETS:LOAD_FAILED",
  DECODE_FAILED: "ASSETS:DECODE_FAILED",
  LOADER_UNAVAILABLE: "ASSETS:LOADER_UNAVAILABLE",
  NOT_LOADED: "ASSETS:NOT_LOADED",
  FEATURE_DISABLED: "ASSETS:FEATURE_DISABLED",
} as const;

export type AssetsErrorCode = (typeof AssetsErrorCodes)[keyof typeof AssetsErrorCodes];

const HINTS: Record<AssetsErrorCode, string> = {
  "ASSETS:LOAD_FAILED":
    "Check the URL and the network. Relative URLs need a host that resolves them.",
  "ASSETS:DECODE_FAILED": "Check that the file matches the kind given to defineAsset.",
  "ASSETS:LOADER_UNAVAILABLE":
    "Run where the loader API exists, or pass createAssetsPlugin({ loaders }) for a headless host.",
  "ASSETS:NOT_LOADED": "Read the asset after the scene preload, for example in onEnter.",
  "ASSETS:FEATURE_DISABLED": "Set features.scenePreload = true in gwen.config.ts.",
};

/** Error of `@gwenjs/assets`. It names the asset: its kind and its URL. */
export class GwenAssetsError extends GwenError {
  static readonly docsBase = "https://gwenjs.github.io/assets";

  readonly kind: AssetKind;
  readonly url: string;

  constructor(
    code: AssetsErrorCode,
    what: string,
    options: { kind: AssetKind; url: string; composable?: string; cause?: unknown },
  ) {
    super(code, what, {
      ...(options.composable !== undefined ? { composable: options.composable } : {}),
      ...(options.cause !== undefined ? { cause: options.cause } : {}),
      hint: __GWEN_DEV__ ? HINTS[code] : undefined,
    });
    this.name = "GwenAssetsError";
    this.kind = options.kind;
    this.url = options.url;
  }
}
