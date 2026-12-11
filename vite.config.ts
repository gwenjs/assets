import { resolve } from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import { engineEntryAliases } from "@gwenjs/vite";

/** The core module of a `#gwen/<x>` id, so a built `.d.ts` names `@gwenjs/core/<x>`, as the built `.js` does. */
function coreModule(id: string): string {
  return engineEntryAliases().find(({ find }) => find.test(id))?.replacement ?? id;
}

export default defineConfig({
  plugins: [
    dts({
      include: ["src"],
      outDir: "dist",
      rollupTypes: false,
      entryRoot: "src",
      pathsToAliases: false,
      // vite-plugin-dts would turn the alias target into a relative path (`../@gwenjs/core`).
      aliasesExclude: [/^#gwen\//],
      beforeWriteFile: (filePath, content) => ({
        filePath,
        content: content.replace(
          /(["'])(#gwen\/[a-z]+)\1/g,
          (_match, quote: string, id: string) => `${quote}${coreModule(id)}${quote}`,
        ),
      }),
    }),
  ],
  resolve: { alias: engineEntryAliases() },
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, "src/index.ts"),
        module: resolve(import.meta.dirname, "src/module.ts"),
        extension: resolve(import.meta.dirname, "src/extension.ts"),
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: [/^@gwenjs\//],
    },
  },
});
