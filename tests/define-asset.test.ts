import { afterEach, describe, expect, it, vi } from "vitest";
import { defineAsset } from "../src/index.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("defineAsset", () => {
  it("returns a frozen ref with key kind:url", () => {
    const ref = defineAsset("json", "/data/level.json");
    expect(Object.isFrozen(ref)).toBe(true);
    expect(ref).toEqual({ kind: "json", url: "/data/level.json", key: "json:/data/level.json" });
  });

  it("normalises a URL instance with String()", () => {
    const ref = defineAsset("image", new URL("https://x.test/a.png"));
    expect(ref.url).toBe("https://x.test/a.png");
    expect(ref.key).toBe("image:https://x.test/a.png");
  });

  it("returns its ref without touching fetch", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const ref = defineAsset("audio", "/a.ogg");
    expect(ref.key).toBe("audio:/a.ogg");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("keeps an empty URL and a custom kind as given", () => {
    expect(defineAsset("json", "").key).toBe("json:");
    expect(defineAsset("mesh", "/m.bin").key).toBe("mesh:/m.bin");
  });
});
