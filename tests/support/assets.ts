import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { GwenEngine } from "@gwenjs/core";
import { createEngine } from "@gwenjs/core/node";
import type { AssetKind, AssetRef, AssetValue } from "@gwenjs/schema";
import { expect } from "vitest";
import type { AssetLoaders } from "../../src/index.js";
import { createAssetsPlugin, preloadAsset } from "../../src/index.js";

const engines: GwenEngine[] = [];
const servers: Array<() => Promise<void>> = [];

/** A real light engine of `@gwenjs/core/node`. `releaseAll` stops it. */
export async function openEngine(): Promise<GwenEngine> {
  const engine = await createEngine({ variant: "light", maxEntities: 64 });
  engines.push(engine);
  return engine;
}

/** An engine with `createAssetsPlugin({ loaders })` installed. */
export async function openAssetsEngine(loaders?: Partial<AssetLoaders>): Promise<GwenEngine> {
  const engine = await openEngine();
  await engine.use(createAssetsPlugin(loaders === undefined ? undefined : { loaders }));
  return engine;
}

/** The value of `preloadAsset`. A rejection is a failed assertion, never a raw error. */
export async function loaded<K extends AssetKind>(
  engine: GwenEngine,
  ref: AssetRef<K>,
): Promise<AssetValue<K>> {
  const outcome = await preloadAsset(engine, ref).then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  expect("value" in outcome, `preloadAsset(${ref.key}) resolves`).toBe(true);
  if (!("value" in outcome)) throw new Error("unreachable");
  return outcome.value;
}

/** Stops every engine and closes every server opened since the last call. Run it in `afterEach`. */
export async function releaseAll(): Promise<void> {
  const stopping = engines.splice(0).map((engine) => engine.stop());
  const closing = servers.splice(0).map((close) => close());
  await Promise.all([...stopping, ...closing]);
}

export interface Route {
  status: number;
  body: string;
}

/** A loopback HTTP server that answers `routes` by path and 404 for any other path. Origin has no trailing slash. */
export async function startServer(routes: Record<string, Route>): Promise<string> {
  const server = createServer((request, response) => {
    const route = routes[request.url ?? ""] ?? { status: 404, body: "not found" };
    response.writeHead(route.status, { "content-type": "application/octet-stream" });
    response.end(route.body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(
    () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  );
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

/** An origin nobody listens on: a fetch of it fails with a network error. */
export async function closedOrigin(): Promise<string> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return `http://127.0.0.1:${port}`;
}

/** A promise settled from outside, to hold a loader open. */
export function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
} {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** A bitmap that counts `close()`. It implements `ImageBitmap` without a cast. */
export class FakeBitmap implements ImageBitmap {
  readonly width = 1;
  readonly height = 1;
  closed = 0;
  close(): void {
    this.closed += 1;
  }
}

/** An `AudioBuffer` that holds no samples. */
export class SilentAudioBuffer implements AudioBuffer {
  readonly length = 1;
  readonly duration = 1;
  readonly numberOfChannels = 1;
  readonly sampleRate = 44100;
  getChannelData(): Float32Array<ArrayBuffer> {
    return new Float32Array(1);
  }
  copyFromChannel(): void {}
  copyToChannel(): void {}
}
