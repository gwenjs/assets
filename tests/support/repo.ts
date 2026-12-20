import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Asserts the file exists first, so an absent file is an assertion failure, not an ENOENT. */
export function readText(file: string): string {
  expect(existsSync(path.join(root, file)), `${file} exists`).toBe(true);
  return readFileSync(path.join(root, file), "utf8");
}

/** The parsed JSON of a file of the repository, as a record. */
export function readJson(file: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(readText(file));
  expect(isRecord(parsed), `${file} is a JSON object`).toBe(true);
  return isRecord(parsed) ? parsed : {};
}

/** One dependency section of `package.json` as name -> spec. A missing section is empty. */
export function section(manifest: Record<string, unknown>, name: string): Record<string, string> {
  const value = manifest[name];
  const out: Record<string, string> = {};
  if (!isRecord(value)) return out;
  for (const [key, spec] of Object.entries(value)) if (typeof spec === "string") out[key] = spec;
  return out;
}

/** Every `.ts` file under `dir` (not `.d.ts`). */
export function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sources(full);
    return full.endsWith(".ts") && !full.endsWith(".d.ts") ? [full] : [];
  });
}

/** Every `.ts` file under the given directories, as a path relative to the root. `node_modules` is skipped. */
export function sourceFiles(dirs: string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.name === "node_modules") continue;
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith(".ts")) out.push(rel);
    }
  };
  for (const dir of dirs) walk(dir);
  return out.sort();
}
