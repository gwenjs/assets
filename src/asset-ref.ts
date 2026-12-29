import type { AssetKind, AssetRef } from "@gwenjs/schema";

/** A dev build. `typeof`: plain Node, with no Vite, defines nothing. */
export const DEV = typeof __GWEN_DEV__ !== "undefined" && __GWEN_DEV__;

/** The refs that `defineAsset` made. Dev only. */
const made = new WeakSet<AssetRef>();

/** Dev only: `false` for a ref made by hand, that the build cannot see. */
export function isMade(ref: AssetRef): boolean {
  return made.has(ref);
}

/** Describes one asset: a frozen ref, no I/O, no engine, no validation. */
export function defineAsset<K extends AssetKind>(kind: K, url: string | URL): AssetRef<K> {
  const text = String(url);
  const ref = Object.freeze({ kind, url: text, key: `${kind}:${text}` });
  if (DEV) made.add(ref);
  return ref;
}
