import { describe, expect, it } from "vitest";
import { AssetsErrorCodes, GwenAssetsError } from "../src/errors.js";

describe("GwenAssetsError", () => {
  it("carries the code, the kind and the url, links to the Pages docs and keeps the hint for dev only", () => {
    const cause = new TypeError("boom");
    const error = new GwenAssetsError(
      AssetsErrorCodes.LOAD_FAILED,
      'Failed to load image "/a.png" (HTTP 404).',
      { kind: "image", url: "/a.png", composable: "useAsset", cause },
    );
    expect(error.code).toBe("ASSETS:LOAD_FAILED");
    expect(error.kind).toBe("image");
    expect(error.url).toBe("/a.png");
    expect(error.cause).toBe(cause);
    expect(error.composable).toBe("useAsset");
    expect(error.docsUrl).toBe("https://gwenjs.github.io/assets/api/errors#assets-load-failed");
    expect(error.hint === undefined).toBe(!__GWEN_DEV__);
  });

  it("lists exactly the five ASSETS: codes", () => {
    expect(Object.values(AssetsErrorCodes).sort()).toEqual([
      "ASSETS:DECODE_FAILED",
      "ASSETS:FEATURE_DISABLED",
      "ASSETS:LOADER_UNAVAILABLE",
      "ASSETS:LOAD_FAILED",
      "ASSETS:NOT_LOADED",
    ]);
  });
});
