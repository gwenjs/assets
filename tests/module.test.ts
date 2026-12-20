import type { AutoImport, GwenKit, PluginDeclaration } from "@gwenjs/schema";
import { describe, expect, it } from "vitest";
import assetsModule from "../src/module.js";

interface Recorded {
  plugins: PluginDeclaration[];
  imports: AutoImport[];
}

/** A kit that records the plugin declarations and the auto-imports and ignores every other call. */
function recordingKit(recorded: Recorded): GwenKit {
  const kit = {
    addPlugin: (declaration: PluginDeclaration) => {
      recorded.plugins.push(declaration);
    },
    addAutoImports: (imports: AutoImport[]) => {
      recorded.imports.push(...imports);
    },
    addVitePlugin() {},
    addSourceTransform() {},
    extendViteConfig() {},
    hook() {},
    options: {},
    useFeature(): void {},
  };
  return kit;
}

async function runModule(): Promise<Recorded> {
  const recorded: Recorded = { plugins: [], imports: [] };
  await assetsModule.setup({}, recordingKit(recorded));
  return recorded;
}

describe("module", () => {
  it("the module default export has meta.name @gwenjs/assets and adds a PluginDeclaration", async () => {
    const { plugins } = await runModule();
    expect(assetsModule.meta?.name).toBe("@gwenjs/assets");
    expect(plugins).toHaveLength(1);
    expect(plugins[0]).toMatchObject({ src: "@gwenjs/assets", export: "createAssetsPlugin" });
    expect(plugins[0]).not.toHaveProperty("setup");
  });

  it("the module declaration provides assets and assets:extension", async () => {
    const { plugins } = await runModule();
    expect(plugins[0]?.provides).toEqual(["assets", "assets:extension"]);
  });

  it("the module auto-imports defineAsset and useAsset from @gwenjs/assets", async () => {
    const { imports } = await runModule();
    expect(imports.map((entry) => `${entry.name} from ${entry.from}`).sort()).toEqual([
      "defineAsset from @gwenjs/assets",
      "useAsset from @gwenjs/assets",
    ]);
  });
});
