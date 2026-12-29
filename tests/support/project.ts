import { cpSync, mkdirSync, symlinkSync } from "node:fs";
import path from "node:path";

/** What a fixture project resolves from its own `node_modules`: the framework, and this package. */
const LINKED = ["@gwenjs/app", "@gwenjs/core", "@gwenjs/kit", "@gwenjs/renderer-core"];

/** Copies the game `tests/fixtures/<fixture>` to `dir`, and links the packages it imports, `dist` of this one included. */
export function copyProject(root: string, fixture: string, dir: string): void {
  cpSync(path.join(root, "tests/fixtures", fixture), dir, { recursive: true });
  const scope = path.join(dir, "node_modules/@gwenjs");
  mkdirSync(scope, { recursive: true });
  for (const name of LINKED) {
    const link = path.join(scope, name.split("/")[1] ?? name);
    symlinkSync(path.join(root, "node_modules", name), link, "dir");
  }
  symlinkSync(root, path.join(scope, "assets"), "dir");
}
