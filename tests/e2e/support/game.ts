import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { gwen } from "@gwenjs/vite";
import { build } from "vite";
import { copyProject } from "../../support/project.js";

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
};

/** A built game on a real server. */
export interface Game {
  readonly url: string;
  /** How many requests the server got for `file`. */
  asked(file: string): number;
  close(): Promise<void>;
}

/**
 * Builds `tests/fixtures/<fixture>` like a game that installs the built package, and serves it with
 * the files of `pictures`. The browser keeps no picture in its HTTP cache: each load is a request.
 */
export async function openGame(fixture: string, pictures: Record<string, Buffer>): Promise<Game> {
  const scratch = await mkdtemp(path.join(tmpdir(), "gwen-assets-e2e-"));
  const [app, dist] = [path.join(scratch, "app"), path.join(scratch, "dist")];
  const clean = () => rm(scratch, { recursive: true, force: true });
  try {
    copyProject(path.resolve(import.meta.dirname, "../../.."), fixture, app);
    await build({
      root: app,
      configFile: false,
      plugins: gwen(),
      logLevel: "warn",
      build: { outDir: dist, emptyOutDir: true },
    });
  } catch (error) {
    await clean();
    throw error;
  }
  const asked = new Map<string, number>();
  const server = createServer((request, response) => {
    const file = new URL(request.url ?? "/", "http://game").pathname;
    asked.set(file, (asked.get(file) ?? 0) + 1);
    const picture = pictures[file];
    if (picture !== undefined) {
      response.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
      response.end(picture);
      return;
    }
    const name = file === "/" ? "index.html" : file.slice(1);
    try {
      const body = readFileSync(path.join(dist, name));
      response.writeHead(200, { "content-type": TYPES[path.extname(name)] ?? "" });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    asked: (file) => asked.get(file) ?? 0,
    async close() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      await clean();
    },
  };
}
