import { afterAll, describe, expect, it } from "vitest";
import { chunksOf, cleanBundles } from "./support/bundle.js";

const ASSET_MARKERS = ["ASSETS:", "@gwenjs/assets", "createAssetsPlugin", "GwenAssetsError"];
const CODES = [
  "ASSETS:LOAD_FAILED",
  "ASSETS:DECODE_FAILED",
  "ASSETS:LOADER_UNAVAILABLE",
  "ASSETS:NOT_LOADED",
];

afterAll(cleanBundles);

describe("production bundle", () => {
  it("the build resolves and the entry chunk contains createEngine", async () => {
    const chunks = Object.entries(await chunksOf("app-without-assets"));
    expect(chunks.length).toBeGreaterThan(0);
    expect(
      chunks.filter(([, text]) => text.includes("createEngine")).map(([name]) => name),
    ).not.toEqual([]);
  });

  it("a config without @gwenjs/assets emits no ASSETS: string in any chunk", async () => {
    const chunks = Object.entries(await chunksOf("app-without-assets"));
    const offenders = chunks.flatMap(([name, text]) =>
      ASSET_MARKERS.filter((marker) => text.includes(marker)).map((marker) => `${name}: ${marker}`),
    );
    expect(offenders).toEqual([]);
  });

  it("a config with @gwenjs/assets emits the ASSETS: codes", async () => {
    const text = Object.values(await chunksOf("app-with-assets")).join("\n");
    expect(CODES.filter((code) => !text.includes(code))).toEqual([]);
    expect(text).toContain("createAssetsPlugin");
  });
});
