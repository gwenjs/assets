import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { gwen } from "@gwenjs/vite";
import { build } from "vite";
import { expect } from "vitest";
import { root } from "./repo.js";

export type Fixture = "app-without-assets" | "app-with-assets";

/** What a fixture project resolves from its own `node_modules`: the framework, and this package. */
const LINKED = ["@gwenjs/app", "@gwenjs/core"];

const scratch = mkdtempSync(path.join(os.tmpdir(), "gwen-assets-bundle-"));
const built = new Map<Fixture, Promise<Record<string, string>>>();

/** Copies the fixture to the scratch directory and links the packages it imports, `dist` of this one included. */
function project(fixture: Fixture): string {
  const dir = path.join(scratch, fixture);
  cpSync(path.join(root, "tests/fixtures", fixture), dir, { recursive: true });
  const scope = path.join(dir, "node_modules/@gwenjs");
  mkdirSync(scope, { recursive: true });
  for (const name of LINKED)
    symlinkSync(
      path.join(root, "node_modules", name),
      path.join(scope, name.split("/")[1] ?? name),
      "dir",
    );
  symlinkSync(root, path.join(scope, "assets"), "dir");
  return dir;
}

/** The text of every `.js` chunk of a production build of the fixture, by file name. One build per fixture. */
export function chunksOf(fixture: Fixture): Promise<Record<string, string>> {
  const known = built.get(fixture);
  if (known) return known;
  const made = buildFixture(fixture);
  built.set(fixture, made);
  return made;
}

async function buildFixture(fixture: Fixture): Promise<Record<string, string>> {
  expect(
    existsSync(path.join(root, "dist/module.js")),
    "dist/module.js: run pnpm build first",
  ).toBe(true);
  const outDir = path.join(scratch, `${fixture}-dist`);
  await build({
    root: project(fixture),
    configFile: false,
    plugins: gwen(),
    logLevel: "silent",
    mode: "production",
    build: { outDir, emptyOutDir: true, minify: true },
  });
  const assets = path.join(outDir, "assets");
  const files = (existsSync(assets) ? readdirSync(assets) : []).filter((file) =>
    file.endsWith(".js"),
  );
  return Object.fromEntries(
    files.map((file) => [file, readFileSync(path.join(assets, file), "utf8")]),
  );
}

/** Removes the scratch directory: the project copies, their links, the generated `.gwen` and the builds. */
export function cleanBundles(): void {
  rmSync(scratch, { recursive: true, force: true });
}
