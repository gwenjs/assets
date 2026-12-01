import { AssetsErrorCodes, GwenAssetsError } from "./errors.js";
import type { AssetKind, AssetValue } from "@gwenjs/schema";
import type { AssetLoaders } from "./types.js";

function unavailable(kind: AssetKind, url: string, reason: string): GwenAssetsError {
  return new GwenAssetsError(
    AssetsErrorCodes.LOADER_UNAVAILABLE,
    `No loader for ${kind} "${url}": ${reason}.`,
    { kind, url },
  );
}

/** Fetches `url`. Every global is read here, inside the call, never at import. */
async function fetchBody(kind: AssetKind, url: string): Promise<Response> {
  if (typeof fetch !== "function") throw unavailable(kind, url, "fetch is not available");
  const response = await fetch(url);
  if (!response.ok) {
    throw new GwenAssetsError(
      AssetsErrorCodes.LOAD_FAILED,
      `Failed to load ${kind} "${url}" (HTTP ${response.status}).`,
      { kind, url },
    );
  }
  return response;
}

function decodeFailed(kind: AssetKind, url: string, cause: unknown): GwenAssetsError {
  return new GwenAssetsError(AssetsErrorCodes.DECODE_FAILED, `Failed to decode ${kind} "${url}".`, {
    kind,
    url,
    cause,
  });
}

/** Default loaders. `json` needs `fetch` only: it runs in headless Node. */
export const defaultLoaders: AssetLoaders = {
  async json(url): Promise<AssetValue<"json">> {
    const response = await fetchBody("json", url);
    try {
      return await response.json();
    } catch (cause) {
      throw decodeFailed("json", url, cause);
    }
  },
  async image(url): Promise<ImageBitmap> {
    if (typeof createImageBitmap !== "function") {
      throw unavailable("image", url, "createImageBitmap is not available");
    }
    const response = await fetchBody("image", url);
    try {
      return await createImageBitmap(await response.blob());
    } catch (cause) {
      throw decodeFailed("image", url, cause);
    }
  },
  async audio(url): Promise<AudioBuffer> {
    if (typeof OfflineAudioContext !== "function") {
      throw unavailable("audio", url, "OfflineAudioContext is not available");
    }
    const response = await fetchBody("audio", url);
    try {
      return await new OfflineAudioContext(1, 1, 44100).decodeAudioData(
        await response.arrayBuffer(),
      );
    } catch (cause) {
      throw decodeFailed("audio", url, cause);
    }
  },
};

type Loader = (url: string) => Promise<unknown>;

/** The loader of `kind`, or `undefined`. A switch, so a kind named like an Object.prototype member finds nothing. */
export function loaderFor(loaders: Partial<AssetLoaders>, kind: AssetKind): Loader | undefined {
  switch (kind) {
    case "json":
      return loaders.json;
    case "image":
      return loaders.image;
    case "audio":
      return loaders.audio;
    default:
      return undefined;
  }
}

/** An error from a loader as a `GwenAssetsError`: its own pass through, anything else is `LOAD_FAILED`. */
export function wrapLoaderError(kind: AssetKind, url: string, error: unknown): GwenAssetsError {
  if (error instanceof GwenAssetsError) return error;
  return new GwenAssetsError(AssetsErrorCodes.LOAD_FAILED, `Failed to load ${kind} "${url}".`, {
    kind,
    url,
    cause: error,
  });
}

export function noLoader(kind: AssetKind, url: string): GwenAssetsError {
  return unavailable(kind, url, "no loader is registered for this kind");
}
