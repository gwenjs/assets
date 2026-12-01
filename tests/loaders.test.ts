import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineAsset, GwenAssetsError, preloadAsset } from "../src/index.js";
import {
  closedOrigin,
  FakeBitmap,
  openAssetsEngine,
  releaseAll,
  SilentAudioBuffer,
  startServer,
} from "./support/assets.js";
import { root, sources } from "./support/repo.js";

afterEach(async () => {
  vi.unstubAllGlobals();
  await releaseAll();
});

/** The rejection of `promise`, or a failed assertion when it resolves. */
async function rejection(promise: Promise<unknown>): Promise<GwenAssetsError> {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(GwenAssetsError);
  if (!(error instanceof GwenAssetsError)) throw new Error("unreachable");
  return error;
}

describe("default json loader (real fetch, local server)", () => {
  it("json resolves the parsed body", async () => {
    expect(typeof document).toBe("undefined");
    const origin = await startServer({
      "/level.json": { status: 200, body: '{"w":3,"tiles":[1,2]}' },
    });
    const engine = await openAssetsEngine();
    await expect(
      preloadAsset(engine, defineAsset("json", `${origin}/level.json`)),
    ).resolves.toEqual({ w: 3, tiles: [1, 2] });
  });

  it("json rejects LOAD_FAILED with the HTTP status on a non-2xx response", async () => {
    const origin = await startServer({ "/boom.json": { status: 500, body: "x" } });
    const engine = await openAssetsEngine();
    for (const [name, status] of [
      ["gone.json", 404],
      ["boom.json", 500],
    ] as const) {
      const url = `${origin}/${name}`;
      const error = await rejection(preloadAsset(engine, defineAsset("json", url)));
      expect(error.code).toBe("ASSETS:LOAD_FAILED");
      expect(error.kind).toBe("json");
      expect(error.url).toBe(url);
      expect(error.message).toContain(`Failed to load json "${url}" (HTTP ${status}).`);
    }
  });

  it("json rejects LOAD_FAILED with the network error as cause when nothing listens", async () => {
    const url = `${await closedOrigin()}/a.json`;
    const engine = await openAssetsEngine();
    const error = await rejection(preloadAsset(engine, defineAsset("json", url)));
    expect(error.code).toBe("ASSETS:LOAD_FAILED");
    expect(error.url).toBe(url);
    expect(error.cause).toBeInstanceOf(Error);
  });

  it("json rejects DECODE_FAILED with the parse error as cause", async () => {
    const origin = await startServer({ "/bad.json": { status: 200, body: "{not json" } });
    const engine = await openAssetsEngine();
    const url = `${origin}/bad.json`;
    const error = await rejection(preloadAsset(engine, defineAsset("json", url)));
    expect(error.code).toBe("ASSETS:DECODE_FAILED");
    expect(error.kind).toBe("json");
    expect(error.url).toBe(url);
    expect(error.message).toContain(`Failed to decode json "${url}".`);
    expect(error.cause).toBeInstanceOf(SyntaxError);
  });

  it("json rejects LOADER_UNAVAILABLE when fetch is absent", async () => {
    const engine = await openAssetsEngine();
    vi.stubGlobal("fetch", undefined);
    const error = await rejection(preloadAsset(engine, defineAsset("json", "/a.json")));
    expect(error.code).toBe("ASSETS:LOADER_UNAVAILABLE");
    expect(error.kind).toBe("json");
    expect(error.url).toBe("/a.json");
  });
});

describe("default image loader", () => {
  it("image resolves the bitmap that createImageBitmap returns", async () => {
    const origin = await startServer({ "/a.png": { status: 200, body: "png-bytes" } });
    const bitmap = new FakeBitmap();
    const seen: Blob[] = [];
    const decode = vi.fn(async (blob: Blob) => {
      seen.push(blob);
      return bitmap;
    });
    vi.stubGlobal("createImageBitmap", decode);
    const engine = await openAssetsEngine();
    await expect(preloadAsset(engine, defineAsset("image", `${origin}/a.png`))).resolves.toBe(
      bitmap,
    );
    expect(decode).toHaveBeenCalledTimes(1);
    const blob = seen[0];
    expect(blob).toBeInstanceOf(Blob);
    if (!(blob instanceof Blob)) throw new Error("unreachable");
    expect(await blob.text()).toBe("png-bytes");
  });

  it("image rejects LOAD_FAILED with the HTTP status on a non-2xx response", async () => {
    const origin = await startServer({});
    vi.stubGlobal("createImageBitmap", async () => new FakeBitmap());
    const engine = await openAssetsEngine();
    const url = `${origin}/gone.png`;
    const error = await rejection(preloadAsset(engine, defineAsset("image", url)));
    expect(error.code).toBe("ASSETS:LOAD_FAILED");
    expect(error.message).toContain(`Failed to load image "${url}" (HTTP 404).`);
  });

  it("image rejects DECODE_FAILED with the decoder error as cause", async () => {
    const origin = await startServer({ "/a.png": { status: 200, body: "not an image" } });
    const failure = new Error("InvalidStateError");
    vi.stubGlobal("createImageBitmap", async () => Promise.reject(failure));
    const engine = await openAssetsEngine();
    const url = `${origin}/a.png`;
    const error = await rejection(preloadAsset(engine, defineAsset("image", url)));
    expect(error.code).toBe("ASSETS:DECODE_FAILED");
    expect(error.kind).toBe("image");
    expect(error.cause).toBe(failure);
  });

  it("image rejects LOADER_UNAVAILABLE without createImageBitmap", async () => {
    const engine = await openAssetsEngine();
    vi.stubGlobal("createImageBitmap", undefined);
    const error = await rejection(preloadAsset(engine, defineAsset("image", "/a.png")));
    expect(error.code).toBe("ASSETS:LOADER_UNAVAILABLE");
    expect(error.kind).toBe("image");
    expect(error.url).toBe("/a.png");
  });
});

describe("default audio loader", () => {
  class FakeOfflineContext {
    static failure: Error | undefined;
    static created: FakeOfflineContext | undefined;
    readonly args: readonly unknown[];
    received: ArrayBuffer | undefined;

    constructor(...args: unknown[]) {
      this.args = args;
      FakeOfflineContext.created = this;
    }

    decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer> {
      this.received = data;
      return FakeOfflineContext.failure === undefined
        ? Promise.resolve(buffer)
        : Promise.reject(FakeOfflineContext.failure);
    }
  }
  const buffer = new SilentAudioBuffer();

  afterEach(() => {
    FakeOfflineContext.failure = undefined;
    FakeOfflineContext.created = undefined;
  });

  it("audio resolves the buffer that decodeAudioData returns", async () => {
    const origin = await startServer({ "/a.ogg": { status: 200, body: "ogg-bytes" } });
    vi.stubGlobal("OfflineAudioContext", FakeOfflineContext);
    const engine = await openAssetsEngine();
    await expect(preloadAsset(engine, defineAsset("audio", `${origin}/a.ogg`))).resolves.toBe(
      buffer,
    );
    const context = FakeOfflineContext.created;
    expect(context?.args).toEqual([1, 1, 44100]);
    const bytes = context?.received;
    expect(bytes).toBeInstanceOf(ArrayBuffer);
    if (!(bytes instanceof ArrayBuffer)) throw new Error("unreachable");
    expect(new TextDecoder().decode(bytes)).toBe("ogg-bytes");
  });

  it("audio rejects DECODE_FAILED with the decoder error as cause", async () => {
    const origin = await startServer({ "/a.ogg": { status: 200, body: "junk" } });
    FakeOfflineContext.failure = new Error("EncodingError");
    vi.stubGlobal("OfflineAudioContext", FakeOfflineContext);
    const engine = await openAssetsEngine();
    const error = await rejection(preloadAsset(engine, defineAsset("audio", `${origin}/a.ogg`)));
    expect(error.code).toBe("ASSETS:DECODE_FAILED");
    expect(error.kind).toBe("audio");
    expect(error.cause).toBe(FakeOfflineContext.failure);
  });

  it("audio rejects LOADER_UNAVAILABLE without OfflineAudioContext", async () => {
    const engine = await openAssetsEngine();
    expect(typeof OfflineAudioContext).toBe("undefined");
    const error = await rejection(preloadAsset(engine, defineAsset("audio", "/a.ogg")));
    expect(error.code).toBe("ASSETS:LOADER_UNAVAILABLE");
    expect(error.message).toContain(
      'No loader for audio "/a.ogg": OfflineAudioContext is not available.',
    );
  });
});

describe("loader resolution", () => {
  it("a kind with no loader rejects LOADER_UNAVAILABLE, even a name Object.prototype owns", async () => {
    const engine = await openAssetsEngine();
    for (const kind of ["mesh", "constructor", "toString", "__proto__"]) {
      const error = await rejection(preloadAsset(engine, defineAsset(kind, "/m.bin")));
      expect(error.code).toBe("ASSETS:LOADER_UNAVAILABLE");
      expect(error.kind).toBe(kind);
    }
  });

  it("an injected loader replaces the default of its kind only", async () => {
    const engine = await openAssetsEngine({ json: async () => ({ injected: true }) });
    vi.stubGlobal("createImageBitmap", undefined);
    await expect(preloadAsset(engine, defineAsset("json", "/a.json"))).resolves.toEqual({
      injected: true,
    });
    const error = await rejection(preloadAsset(engine, defineAsset("image", "/a.png")));
    expect(error.code).toBe("ASSETS:LOADER_UNAVAILABLE");
  });

  it("a rejection from an injected loader is wrapped as LOAD_FAILED with cause", async () => {
    const failure = new TypeError("socket hang up");
    const engine = await openAssetsEngine({ json: async () => Promise.reject(failure) });
    const error = await rejection(preloadAsset(engine, defineAsset("json", "/a.json")));
    expect(error.code).toBe("ASSETS:LOAD_FAILED");
    expect(error.kind).toBe("json");
    expect(error.url).toBe("/a.json");
    expect(error.cause).toBe(failure);
  });

  it("an injected GwenAssetsError is passed through unchanged", async () => {
    const own = new GwenAssetsError("ASSETS:DECODE_FAILED", "custom", {
      kind: "json",
      url: "/other.json",
    });
    const engine = await openAssetsEngine({ json: async () => Promise.reject(own) });
    const error = await rejection(preloadAsset(engine, defineAsset("json", "/a.json")));
    expect(error).toBe(own);
  });

  it("a loader that throws synchronously is wrapped as LOAD_FAILED too", async () => {
    const failure = new RangeError("sync");
    const engine = await openAssetsEngine({
      json: () => {
        throw failure;
      },
    });
    const error = await rejection(preloadAsset(engine, defineAsset("json", "/a.json")));
    expect(error.code).toBe("ASSETS:LOAD_FAILED");
    expect(error.cause).toBe(failure);
  });
});

const GLOBALS = new Set([
  "fetch",
  "document",
  "window",
  "Image",
  "AudioContext",
  "OfflineAudioContext",
  "createImageBitmap",
]);

/** Names of the browser globals read outside any function body of `file`, and inside one. */
function globalReads(file: string): { top: string[]; inside: string[] } {
  const sourceFile = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.ES2022,
    true,
  );
  const top: string[] = [];
  const inside: string[] = [];
  const visit = (node: ts.Node, depth: number): void => {
    if (ts.isIdentifier(node) && GLOBALS.has(node.text))
      (depth === 0 ? top : inside).push(node.text);
    const deeper = ts.isFunctionLike(node) ? depth + 1 : depth;
    ts.forEachChild(node, (child) => visit(child, deeper));
  };
  visit(sourceFile, 0);
  return { top, inside };
}

describe("module hygiene", () => {
  it("module top level touches no global and the loaders read them inside calls", () => {
    const reads = sources(path.join(root, "src")).map((file) => ({
      file: path.basename(file),
      ...globalReads(file),
    }));
    const inside = reads.flatMap((entry) => entry.inside);
    expect([...new Set(inside)].sort()).toEqual([
      "OfflineAudioContext",
      "createImageBitmap",
      "fetch",
    ]);
    expect(reads.flatMap((entry) => entry.top.map((name) => `${entry.file}: ${name}`))).toEqual([]);
  });
});
