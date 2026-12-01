import type { AssetKind, AssetRef } from "@gwenjs/schema";

/** Describes one asset: a frozen ref, no I/O, no engine, no validation. */
export function defineAsset<K extends AssetKind>(kind: K, url: string | URL): AssetRef<K> {
  const text = String(url);
  return Object.freeze({ kind, url: text, key: `${kind}:${text}` });
}
