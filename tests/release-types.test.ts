import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { readText, root } from "./support/repo.js";

const PROBE = path.join(root, "probe-release.ts");

/** Diagnostics of `source`, with `@gwenjs/assets` resolved to the built `dist/index.d.ts`. */
function diagnosticsOf(source: string): string[] {
  readText("dist/index.d.ts");
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    types: [],
    skipLibCheck: true,
    paths: { "@gwenjs/assets": [path.join(root, "dist/index.d.ts")] },
  };
  const host = ts.createCompilerHost(options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (name, languageVersion, ...rest) =>
    name === PROBE
      ? ts.createSourceFile(name, source, languageVersion)
      : original(name, languageVersion, ...rest);
  const exists = host.fileExists.bind(host);
  host.fileExists = (name) => name === PROBE || exists(name);
  return ts
    .getPreEmitDiagnostics(ts.createProgram([PROBE], options, host))
    .map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n"));
}

const scene = (value: string) => `
  import { defineScene } from "@gwenjs/core/scene";
  export const A = defineScene("a", () => {}, { assets: ${value} });
`;

describe("the assets scene option is typed by the module augmentation", () => {
  it("without @gwenjs/assets, assets on defineScene is a type error", () => {
    expect(diagnosticsOf(scene('"release"')).join("\n")).toMatch(/assets/);
  });

  it('with @gwenjs/assets, "keep" and "release" compile and any other value is a type error', () => {
    const typed = (value: string) => diagnosticsOf(`import "@gwenjs/assets";${scene(value)}`);
    expect({
      release: typed('"release"'),
      keep: typed('"keep"'),
      other: typed('"drop"').length,
    }).toEqual({ release: [], keep: [], other: 1 });
  });
});
