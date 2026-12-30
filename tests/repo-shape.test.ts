import { existsSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { isRecord, readJson, readText, root, section, sourceFiles } from "./support/repo.js";

const CORE_RANGE = "^1.0.0-alpha.0";
const SCHEMA_RANGE = "^1.0.0-alpha.0";
const STACK_PIN = /^1\.0\.0-integration\.\d{14}\.g[0-9a-f]{7}$/;

/** The types `text` takes from a `#gwen/*` entry. A type imported without the `type` keyword is not seen. */
function engineTypeImports(file: string, text: string): string[] {
  const found: string[] = [];
  const add = (name: string, from: ts.Node | undefined): void => {
    if (from === undefined || !ts.isStringLiteralLike(from)) return;
    if (from.text.startsWith("#gwen/")) found.push(`${file}: ${name} from ${from.text}`);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const names = clause?.namedBindings;
      if (clause?.isTypeOnly) add(clause.getText(), node.moduleSpecifier);
      else if (names !== undefined && ts.isNamedImports(names)) {
        for (const name of names.elements)
          if (name.isTypeOnly) add(name.getText(), node.moduleSpecifier);
      }
    } else if (ts.isExportDeclaration(node)) {
      const names = node.exportClause;
      if (node.isTypeOnly) add(node.getText(), node.moduleSpecifier);
      else if (names !== undefined && ts.isNamedExports(names)) {
        for (const name of names.elements)
          if (name.isTypeOnly) add(name.getText(), node.moduleSpecifier);
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.getText(), node.argument.literal);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  return found;
}

describe("repository shape", () => {
  it("package.json exists and names @gwenjs/assets under MPL-2.0 with LICENSE in files", () => {
    const manifest = readJson("package.json");
    expect(manifest.name).toBe("@gwenjs/assets");
    expect(manifest.license).toBe("MPL-2.0");
    expect(manifest.files).toContain("LICENSE");
  });

  it("exports the root and ./module entries", () => {
    const exportsField = readJson("package.json").exports;
    expect(isRecord(exportsField) ? Object.keys(exportsField) : []).toEqual(
      expect.arrayContaining([".", "./module"]),
    );
  });

  it("dependencies hold nothing and every @gwenjs package is a peer on its framework range", () => {
    const manifest = readJson("package.json");
    expect(section(manifest, "dependencies")).toEqual({});
    expect(section(manifest, "optionalDependencies")).toEqual({});
    expect(section(manifest, "peerDependencies")).toEqual({
      "@gwenjs/core": CORE_RANGE,
      "@gwenjs/kit": CORE_RANGE,
      "@gwenjs/renderer-core": CORE_RANGE,
      "@gwenjs/schema": SCHEMA_RANGE,
    });
  });

  it("no dependency field outside devDependencies names camera-core, app, vite or another plugin", () => {
    const manifest = readJson("package.json");
    expect(Object.keys(section(manifest, "peerDependencies"))).toContain("@gwenjs/core");
    const forbidden = [
      "@gwenjs/camera-core",
      "@gwenjs/app",
      "@gwenjs/vite",
      "@gwenjs/camera2d",
      "@gwenjs/camera3d",
      "@gwenjs/renderer-html",
      "@gwenjs/physics3d",
      "@gwenjs/audio",
      "@gwenjs/renderer-three",
    ];
    const named = ["dependencies", "optionalDependencies", "peerDependencies"].flatMap((field) =>
      Object.keys(section(manifest, field)).filter((name) => forbidden.includes(name)),
    );
    expect(named).toEqual([]);
  });

  it("devDependencies pin the stack packages to one exact version", () => {
    const dev = section(readJson("package.json"), "devDependencies");
    const stack = [
      "@gwenjs/app",
      "@gwenjs/core",
      "@gwenjs/kit",
      "@gwenjs/plugin-conformance",
      "@gwenjs/renderer-core",
      "@gwenjs/schema",
      "@gwenjs/vite",
    ];
    // Vitest 4 throws TypeError if toMatch receives undefined. A missing pin becomes the word, which fails the match.
    for (const name of stack) {
      const spec = dev[name] === undefined ? "undefined" : dev[name];
      expect(spec, name).toMatch(STACK_PIN);
    }
    expect(new Set(stack.map((name) => dev[name])).size).toBe(1);
  });

  it("gwen manifest declares a plugin that provides assets and assets:extension", () => {
    const gwen = readJson("package.json").gwen;
    expect(isRecord(gwen) ? gwen.type : undefined).toBe("plugin");
    expect(isRecord(gwen) ? gwen.provides : undefined).toEqual(["assets", "assets:extension"]);
  });

  it("exports ./extension and the gwen manifest names the hook namespace assets", () => {
    const manifest = readJson("package.json");
    const exportsField = manifest.exports;
    expect(isRecord(exportsField) ? Object.keys(exportsField) : []).toContain("./extension");
    const gwen = manifest.gwen;
    expect(isRecord(gwen) ? gwen.hookNamespace : undefined).toBe("assets");
  });

  it("LICENSE, README.md and oxlint.json exist", () => {
    for (const file of ["LICENSE", "README.md", "oxlint.json"]) {
      expect(existsSync(path.join(root, file)), file).toBe(true);
    }
  });

  it("CI runs on every pull request, and the conformance workflow is called", () => {
    const ci = readText(".github/workflows/ci.yml");
    expect(ci).toMatch(/^\s*pull_request:\s*$/m);
    expect(ci).not.toMatch(/pull_request:\s*\n\s*branches:/);
    expect(ci).toContain("gwenjs/gwen/.github/workflows/plugin-conformance.yml@");
  });

  it("vitest configs define __GWEN_DEV__ and alias only the #gwen entries, with engineEntryAliases", () => {
    for (const file of ["vitest.config.ts", "vitest.wasm.config.ts"]) {
      const config = readText(file);
      expect(config, file).toContain("__GWEN_DEV__");
      expect(config, file).toMatch(/import \{ engineEntryAliases \} from "@gwenjs\/vite"/);
      const aliases = [...config.matchAll(/\balias\b\s*:\s*([^,}\n]*)/g)].map((m) => m[1]?.trim());
      expect(aliases.length, file).toBeGreaterThan(0);
      expect(
        aliases.filter((value) => value !== "engineEntryAliases()"),
        file,
      ).toEqual([]);
    }
  });

  it("the library build resolves the #gwen entries with engineEntryAliases", () => {
    const config = readText("vite.config.ts");
    expect(config).toMatch(/import \{ engineEntryAliases \} from "@gwenjs\/vite"/);
    expect(config).toMatch(/alias:\s*engineEntryAliases\(\)/);
  });

  it("the manifest has no imports field and @gwenjs/core stays out of dependencies", () => {
    const manifest = readJson("package.json");
    expect(manifest).not.toHaveProperty("imports");
    expect(Object.keys(section(manifest, "dependencies"))).not.toContain("@gwenjs/core");
    expect(section(manifest, "devDependencies")["@gwenjs/core"] ?? "undefined").toMatch(STACK_PIN);
  });

  it("src and tests import the core only through #gwen entries, the schema, core/testing and core/node", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(["src", "tests"])) {
      for (const match of readText(file).matchAll(
        /^(?:import|export)\b[^;]*?\bfrom\s+["'](@gwenjs\/core(?:\/[^"']*)?)["']/gm,
      )) {
        const specifier = match[1];
        const testOnly = specifier === "@gwenjs/core/testing" || specifier === "@gwenjs/core/node";
        if (testOnly && file.startsWith("tests/")) continue;
        offenders.push(`${file}: ${specifier}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("src takes no type from a #gwen entry: the engine type is GwenPluginEngine of @gwenjs/schema", () => {
    const files = sourceFiles(["src"]);
    expect(files.length, "src files").toBeGreaterThan(0);

    expect(files.flatMap((file) => engineTypeImports(file, readText(file)))).toEqual([]);
  });

  it("the editor types of the #gwen entries come from @gwenjs/vite/virtual in every tsconfig", () => {
    for (const file of ["tsconfig.json", "tsconfig.test.json"]) {
      const options = readJson(file).compilerOptions;
      const types = isRecord(options) ? options.types : undefined;
      expect(Array.isArray(types) ? types : [], file).toContain("@gwenjs/vite/virtual");
    }
  });

  it("the first release is 0.1.0, and release-please then follows the version of package.json", () => {
    const config = readJson("release-please-config.json");
    // Without it, release-please makes the first release 1.0.0.
    expect(config).toHaveProperty("initial-version", "0.1.0");
    expect(config).toHaveProperty(["packages", ".", "package-name"], "@gwenjs/assets");
    const { version } = readJson("package.json");
    expect(readJson(".release-please-manifest.json")).toEqual({ ".": version });
  });

  it("the VitePress base is /assets/", () => {
    expect(readText("docs/.vitepress/config.ts")).toContain('base: "/assets/"');
  });

  // These three tests read the workflow text. They do not prove the GitHub run.
  it("the docs workflow installs without the @gwenjs stack pins", () => {
    const docs = readText(".github/workflows/deploy-docs.yml");
    const install = "pnpm install --no-frozen-lockfile --ignore-scripts";
    expect(docs).not.toContain("setup-node-pnpm");
    expect(docs).toContain('startswith("@gwenjs/")');
    expect(docs).toContain(install);
    expect(docs.indexOf('startswith("@gwenjs/")')).toBeLessThan(docs.indexOf(install));
    expect(docs.indexOf(install)).toBeLessThan(docs.indexOf("pnpm docs:build"));
  });

  it("the docs workflow builds on pull requests to main and deploys from main only", () => {
    const docs = readText(".github/workflows/deploy-docs.yml");
    expect(docs).toMatch(/pull_request:\s*\n\s*branches:\s*\[main\]/);
    expect(docs).toMatch(/^ {2}deploy:\n {4}if: github\.ref == 'refs\/heads\/main'$/m);
    const build = docs.slice(docs.indexOf("  build:\n"), docs.indexOf("  deploy:\n"));
    expect(build).toContain("run: pnpm docs:build");
    expect(build).not.toMatch(/^ {4}if:/m);
  });

  it("the docs workflow keeps pull request runs out of the pages concurrency group", () => {
    const docs = readText(".github/workflows/deploy-docs.yml");
    expect(docs).toContain(
      "group: ${{ github.event_name == 'pull_request' && format('pages-pr-{0}', github.event.number) || 'pages' }}",
    );
  });

  it("only a push on main of this repository starts a release", () => {
    const release = readText(".github/workflows/release.yml").replace(/\s+/g, " ");
    expect(release).toContain("on: workflow_run:");
    expect(release).toContain("branches: [main]");
    // `branches` reads the name of the head: a branch of a fork can be named main too.
    expect(release).toContain(
      "release-please: name: Release Please runs-on: ubuntu-latest if: >- " +
        "github.event.workflow_run.conclusion == 'success' && " +
        "github.event.workflow_run.event == 'push' && " +
        "github.event.workflow_run.head_repository.full_name == github.repository permissions:",
    );
  });
});
