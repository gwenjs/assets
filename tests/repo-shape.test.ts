import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isRecord, readJson, readText, root, section } from "./support/repo.js";

const CORE_RANGE = "^1.0.0-alpha.0";
const SCHEMA_RANGE = "^0.1.1";
const STACK_PIN = /^1\.0\.0-integration\.\d{14}\.g[0-9a-f]{7}$/;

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
      "@gwenjs/schema": SCHEMA_RANGE,
    });
  });

  it("no dependency field outside devDependencies names renderer-core, camera-core, app, vite or another plugin", () => {
    const manifest = readJson("package.json");
    expect(Object.keys(section(manifest, "peerDependencies"))).toContain("@gwenjs/core");
    const forbidden = [
      "@gwenjs/renderer-core",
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

  it("vitest.config.ts defines __GWEN_DEV__ and aliases nothing", () => {
    const config = readText("vitest.config.ts");
    expect(config).toContain("__GWEN_DEV__");
    expect(config).not.toMatch(/alias/);
  });

  it("release-please manages the root package", () => {
    const config = readJson("release-please-config.json");
    const packages = isRecord(config.packages) ? config.packages : {};
    const rootPackage = packages["."];
    expect(isRecord(rootPackage) ? rootPackage["package-name"] : undefined).toBe("@gwenjs/assets");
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

  it("the docs workflow builds on pull requests to main and deploys only off them", () => {
    const docs = readText(".github/workflows/deploy-docs.yml");
    expect(docs).toMatch(/pull_request:\s*\n\s*branches:\s*\[main\]/);
    expect(docs).toContain("if: github.event_name != 'pull_request'");
  });

  it("the docs workflow keeps pull request runs out of the pages concurrency group", () => {
    const docs = readText(".github/workflows/deploy-docs.yml");
    expect(docs).toContain(
      "group: ${{ github.event_name == 'pull_request' && format('pages-pr-{0}', github.event.number) || 'pages' }}",
    );
  });
});
