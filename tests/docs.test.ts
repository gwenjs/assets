import { describe, expect, it } from "vitest";
import { AssetsErrorCodes, GwenAssetsError } from "../src/index.js";
import { readText } from "./support/repo.js";

const PAGES = [
  {
    lang: "en",
    errors: "docs/api/errors.md",
    api: "docs/api/index.md",
    guide: "docs/guide/getting-started.md",
  },
  {
    lang: "fr",
    errors: "docs/fr/api/errors.md",
    api: "docs/fr/api/index.md",
    guide: "docs/fr/guide/getting-started.md",
  },
] as const;

const SYMBOLS = [
  "defineAsset",
  "useAsset",
  "AssetHandle",
  "createAssetsPlugin",
  "AssetsService",
  "preloadAsset",
];

/** The fragment of the `docsUrl` that `GwenAssetsError` links to for `code`. */
function fragmentOf(code: (typeof AssetsErrorCodes)[keyof typeof AssetsErrorCodes]): string {
  const error = new GwenAssetsError(code, "probe", { kind: "json", url: "/probe.json" });
  return error.docsUrl?.split("#")[1] ?? "";
}

describe.each(PAGES)("docs ($lang)", (page) => {
  it("errors page has one anchor per ASSETS: code, on the fragment the error links to", () => {
    const text = readText(page.errors);
    for (const code of Object.values(AssetsErrorCodes)) {
      const fragment = fragmentOf(code);
      expect(fragment, `docsUrl fragment of ${code}`).not.toBe("");
      expect(text, code).toContain(`### ${code} {#${fragment}}`);
    }
  });

  it("api page documents every public symbol under its own heading", () => {
    const text = readText(page.api);
    for (const symbol of SYMBOLS) expect(text, symbol).toMatch(new RegExp(`^## ${symbol}$`, "m"));
  });

  it("api page shows the headless audio stub with SilentAudioBuffer", () => {
    const text = readText(page.api);
    expect(text).toContain("class SilentAudioBuffer implements AudioBuffer");
    expect(text).toContain("createAssetsPlugin({ loaders: { audio:");
  });

  it("getting-started page shows a scene that calls useAsset", () => {
    expect(readText(page.guide)).toMatch(/useAsset\(\w+\)/);
  });
});

describe.each(PAGES)("extension docs ($lang)", (page) => {
  it("api page documents the ./extension surface under its own heading", () => {
    const text = readText(page.api);
    expect(text).toMatch(/^## Extension$/m);
    for (const name of [
      "ASSETS_EXTENSION_API",
      "ASSETS_PLUGIN_NAME",
      "AssetsExtensionService",
      "AssetKindLoader",
    ]) {
      expect(text, name).toContain(`\`${name}\``);
    }
    expect(text).toContain("extensionApi: { major: 1, minor: 0 }");
    expect(text).toContain("CORE:PLUGIN_EXTENSION_API_MISMATCH");
    expect(text).toContain("(#extension)");
    expect(text).toContain('from "@gwenjs/assets/extension"');
  });

  it("api page names both services the assets plugin provides", () => {
    const text = readText(page.api);
    expect(text).toContain(
      page.lang === "fr"
        ? "services `assets` et `assets:extension`"
        : "`assets` and `assets:extension` services",
    );
  });
});

describe("README", () => {
  it("names the ./extension entry and every name it exports", () => {
    const text = readText("README.md");
    expect(text).not.toContain("Loaders are injected only in code");
    for (const name of [
      "./extension",
      "ASSETS_EXTENSION_API",
      "ASSETS_PLUGIN_NAME",
      "AssetKindLoader",
      "AssetsExtensionService",
    ]) {
      expect(text, name).toContain(name);
    }
  });

  it("shows useAsset usage and no longer says the bodies are inert", () => {
    const text = readText("README.md");
    expect(text).toContain("useAsset(");
    expect(text.toLowerCase()).not.toContain("inert");
  });
});

describe("install line", () => {
  it.each(["README.md", "docs/guide/getting-started.md", "docs/fr/guide/getting-started.md"])(
    "%s installs the npm package @gwenjs/assets, not the unrelated npm package assets",
    (file) => {
      const text = readText(file);
      expect(text).toContain("gwen add @gwenjs/assets");
      expect(text).not.toMatch(/gwen add assets\b/);
    },
  );
});
