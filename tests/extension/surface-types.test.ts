import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { isRecord, readJson, readText, root } from "../support/repo.js";

const PROBE = path.join(root, "probe-extension.ts");

/** The d.ts that `package.json` `exports[subpath].types` points to. */
function typesOf(subpath: "." | "./extension"): string {
  const entry = readJson("package.json").exports;
  const found = isRecord(entry) ? entry[subpath] : undefined;
  const types = isRecord(found) ? found.types : undefined;
  expect(types, `exports ${subpath} types`).toBe(
    subpath === "." ? "./dist/index.d.ts" : "./dist/extension.d.ts",
  );
  return path.join(root, String(types));
}

/** Diagnostics of `source` compiled with `@gwenjs/assets` (the root or `/extension`, per `entry`) resolved through `package.json` `exports` only. */
function diagnosticsOf(source: string, entry: "." | "./extension" = "./extension"): string[] {
  readText("dist/extension.d.ts");
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    types: [],
    skipLibCheck: false,
    paths: { [`@gwenjs/assets${entry.slice(1)}`]: [typesOf(entry)] },
  };
  const host = ts.createCompilerHost(options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (name, languageVersion, ...rest) =>
    name === PROBE
      ? ts.createSourceFile(name, source, languageVersion)
      : original(name, languageVersion, ...rest);
  const exists = host.fileExists.bind(host);
  host.fileExists = (name) => name === PROBE || exists(name);
  const program = ts.createProgram([PROBE], options, host);
  // Only this package's own files: a library check of a dependency is not ours to judge.
  return ts
    .getPreEmitDiagnostics(program)
    .filter((item) => item.file === undefined || !item.file.fileName.includes("/node_modules/"))
    .map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n"));
}

describe("dist/extension.d.ts alone", () => {
  it("types the plugin name, the service key and the loader registry for an extension author", () => {
    const source = `
      import type { GwenExtensionRequirement, GwenProvides } from "@gwenjs/schema";
      import type { AssetsExtensionService } from "@gwenjs/assets/extension";
      export const requirement: GwenExtensionRequirement = {
        name: "@gwenjs/assets",
        extensionApi: { major: 1, minor: 0 },
      };
      export const service: GwenProvides["assets:extension"] = {} as AssetsExtensionService;
      export const count: number = service.loaders.size + service.registrations;
    `;
    expect(diagnosticsOf(source)).toEqual([]);
  });

  it("rejects an extension requirement for another major API", () => {
    const source = `
      import type { GwenExtensionRequirement } from "@gwenjs/schema";
      import type {} from "@gwenjs/assets/extension";
      export const requirement: GwenExtensionRequirement = {
        name: "@gwenjs/assets",
        extensionApi: { major: 2, minor: 0 },
      };
    `;
    const [first] = diagnosticsOf(source);
    expect(first).toContain("not assignable");
  });

  it("the root entry alone, with the library check on, sees both provided keys of the plugin", () => {
    const source = `
      import type { createAssetsPlugin } from "@gwenjs/assets";
      import type { GwenPluginProvidedKeys } from "@gwenjs/kit/plugin";
      export const key: GwenPluginProvidedKeys<typeof createAssetsPlugin> = "assets:extension";
    `;
    expect(diagnosticsOf(source, ".")).toEqual([]);
  });
});
