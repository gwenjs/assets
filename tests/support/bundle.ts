import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { engineEntryAliases, gwen } from "@gwenjs/vite";
import { build } from "vite";
import type { Plugin } from "vite";
import { expect } from "vitest";
import { root } from "./repo.js";

export type Fixture =
  | "app-without-assets"
  | "app-with-assets"
  | "app-use-asset-import"
  | "app-use-asset-auto"
  | "app-use-asset-off"
  | "app-release-scene"
  | "app-release-default"
  | "app-release-invalid";

/** A production build of a fixture: the text of every `.js` chunk by file name, and the feature values `gwen:features` decided. */
export interface FixtureBuild {
  readonly chunks: Record<string, string>;
  readonly flags: Record<string, boolean>;
}

/** What a fixture project resolves from its own `node_modules`: the framework, and this package. */
const LINKED = ["@gwenjs/app", "@gwenjs/core"];

const scratch = mkdtempSync(path.join(os.tmpdir(), "gwen-assets-bundle-"));
const built = new Map<Fixture, Promise<FixtureBuild>>();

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

/** The production build of the fixture. One build per fixture. */
export function buildOf(fixture: Fixture): Promise<FixtureBuild> {
  const known = built.get(fixture);
  if (known) return known;
  const made = buildFixture(fixture);
  built.set(fixture, made);
  return made;
}

/** The text of every `.js` chunk of a production build of the fixture, by file name. */
export async function chunksOf(fixture: Fixture): Promise<Record<string, string>> {
  return (await buildOf(fixture)).chunks;
}

/** What `api.flags()` of the `gwen:features` plugin gives after the build: feature name to its value. */
function flagsOf(plugins: readonly Plugin[]): Record<string, boolean> {
  const api: unknown = plugins.find((plugin) => plugin.name === "gwen:features")?.api;
  if (
    typeof api !== "object" ||
    api === null ||
    !("flags" in api) ||
    typeof api.flags !== "function"
  )
    throw new Error("gwen() has no gwen:features plugin with api.flags()");
  const values: unknown = api.flags();
  if (!(values instanceof Map)) throw new Error("api.flags() is not a Map");
  const flags: Record<string, boolean> = {};
  for (const [name, on] of values)
    if (typeof name === "string" && typeof on === "boolean") flags[name] = on;
  return flags;
}

async function buildFixture(fixture: Fixture): Promise<FixtureBuild> {
  expect(
    existsSync(path.join(root, "dist/module.js")),
    "dist/module.js: run pnpm build first",
  ).toBe(true);
  const outDir = path.join(scratch, `${fixture}-dist`);
  const plugins = gwen();
  await build({
    root: project(fixture),
    configFile: false,
    plugins,
    logLevel: "silent",
    mode: "production",
    build: { outDir, emptyOutDir: true, minify: true },
  });
  const assets = path.join(outDir, "assets");
  const files = (existsSync(assets) ? readdirSync(assets) : []).filter((file) =>
    file.endsWith(".js"),
  );
  const chunks = Object.fromEntries(
    files.map((file) => [file, readFileSync(path.join(assets, file), "utf8")]),
  );
  return { chunks, flags: flagsOf(plugins) };
}

/** The code of a game whose only file is `source`, with this package in its `node_modules` and no module listed. */
export async function gameCode(source: string): Promise<string> {
  const dir = mkdtempSync(path.join(scratch, "game-"));
  const scope = path.join(dir, "node_modules/@gwenjs");
  mkdirSync(scope, { recursive: true });
  symlinkSync(root, path.join(scope, "assets"), "dir");
  const input = path.join(dir, "game.js");
  writeFileSync(input, source);
  const result = await build({
    root: dir,
    configFile: false,
    logLevel: "silent",
    resolve: { alias: engineEntryAliases() },
    build: { write: false, rollupOptions: { input } },
  });
  if (!("output" in result)) throw new Error("one build, one output");
  return result.output
    .map((file) => (file.type === "chunk" ? file.code : file.fileName))
    .join("\n");
}

/** Removes the scratch directory: the project copies, their links, the generated `.gwen` and the builds. */
export function cleanBundles(): void {
  rmSync(scratch, { recursive: true, force: true });
}
