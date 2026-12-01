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

describe("README", () => {
  it("shows useAsset usage and no longer says the bodies are inert", () => {
    const text = readText("README.md");
    expect(text).toContain("useAsset(");
    expect(text.toLowerCase()).not.toContain("inert");
  });
});
