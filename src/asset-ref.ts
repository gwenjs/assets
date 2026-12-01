import type { AssetKind, AssetRef } from "@gwenjs/schema";

/** Inert: the behaviour PR returns a frozen ref with `url: String(url)` and `key: \`${kind}:${url}\``. */
export function defineAsset<K extends AssetKind>(kind: K, _url: string | URL): AssetRef<K> {
  return { kind, url: "", key: "" };
}
