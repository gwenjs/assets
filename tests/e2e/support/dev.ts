import { cpSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gwen } from "@gwenjs/vite";
import { createServer } from "vite";
import { copyProject } from "../../support/project.js";

/** A game on the dev server of Vite. */
export interface DevGame {
  readonly url: string;
  close(): Promise<void>;
}

/**
 * Serves `tests/fixtures/<fixture>` as `gwen dev` does, with the built package installed as files.
 * `features` is the key of that name in `gwen.config.ts`.
 */
export async function openDev(
  fixture: string,
  pictures: Record<string, Buffer>,
  features: Record<string, boolean> = {},
): Promise<DevGame> {
  const root = path.resolve(import.meta.dirname, "../../..");
  // The real path: Vite compares it with the files it serves.
  const app = realpathSync(await mkdtemp(path.join(tmpdir(), "gwen-assets-dev-")));
  const clean = () => rm(app, { recursive: true, force: true });
  try {
    copyProject(root, fixture, app);
    const own = path.join(app, "node_modules/@gwenjs/assets");
    rmSync(own);
    for (const file of ["dist", "package.json"]) {
      cpSync(path.join(root, file), path.join(own, file), { recursive: true });
    }
    // The peer that the package itself imports.
    const schema = path.join(root, "node_modules/@gwenjs/schema");
    symlinkSync(schema, path.join(app, "node_modules/@gwenjs/schema"), "dir");
    for (const [file, bytes] of Object.entries(pictures)) {
      const target = path.join(app, "public", file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
    writeFileSync(
      path.join(app, "gwen.config.ts"),
      `import { defineConfig } from "@gwenjs/app";
import assets from "@gwenjs/assets/module";
export default defineConfig({ mainScene: "main", modules: [assets()], features: ${JSON.stringify(features)} });
`,
    );
    const server = await createServer({
      root: app,
      configFile: false,
      plugins: gwen(),
      logLevel: "warn",
      // The framework packages are links to the store of this repository.
      server: { host: "127.0.0.1", port: 0, fs: { strict: false } },
    });
    await server.listen();
    return {
      url: server.resolvedUrls?.local[0] ?? "",
      async close() {
        await server.close();
        await clean();
      },
    };
  } catch (error) {
    await clean();
    throw error;
  }
}
