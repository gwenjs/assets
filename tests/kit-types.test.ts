// A kit that installs the built package (`pnpm build` first) and imports `./module` alone (gwenjs/gwen#2050).
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import { root } from "./support/repo.js";

const KIT = `
import { defineGwenModule } from "@gwenjs/kit/module";
import assets, { type AssetsModuleOptions } from "@gwenjs/assets/module";

export const options: AssetsModuleOptions = { release: "release" };
export const make = () => assets(options);
export default defineGwenModule({ meta: { name: "kit" }, setup() {} });
`;

/** The errors and the declarations of the kit, compiled as its author does. */
function kitDeclarations(): { errors: string[]; text: string } {
  const kit = mkdtempSync(path.join(tmpdir(), "assets-kit-"));
  try {
    const file = path.join(kit, "kit.ts");
    writeFileSync(file, KIT);
    const scope = path.join(kit, "node_modules/@gwenjs");
    mkdirSync(scope, { recursive: true });
    symlinkSync(root, path.join(scope, "assets"), "dir");
    // A kit is a module: it has the package that types one.
    symlinkSync(path.join(root, "node_modules/@gwenjs/kit"), path.join(scope, "kit"), "dir");
    const program = ts.createProgram([file], {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
      types: [],
      strict: true,
      declaration: true,
      emitDeclarationOnly: true,
      skipLibCheck: true,
    });
    let text = "";
    const { diagnostics } = program.emit(undefined, (_name, content) => {
      text += content;
    });
    const errors = [...ts.getPreEmitDiagnostics(program), ...diagnostics].map((item) =>
      ts.flattenDiagnosticMessageText(item.messageText, "\n"),
    );
    return { errors: [...new Set(errors)], text };
  } finally {
    rmSync(kit, { recursive: true, force: true });
  }
}

it("a kit that imports ./module alone names the options and emits the type of a call that it returns", () => {
  const { errors, text } = kitDeclarations();
  expect(errors).toEqual([]);
  expect(text).toMatch(/make: \(\) => .*AssetsModuleOptions/);
}, 30_000);
