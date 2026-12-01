import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runPluginConformance } from "@gwenjs/plugin-conformance/runtime";
import { describe, expect, it } from "vitest";
import { root } from "../support/repo.js";

describe("assets base surface (RB1)", () => {
  it("the built ./extension entry exports the version and the plugin name", async () => {
    expect(existsSync(path.join(root, "dist/extension.js")), "dist/extension.js exists").toBe(true);
    const entry = await import(pathToFileURL(path.join(root, "dist/extension.js")).href);
    expect(Object.keys(entry).sort()).toEqual(["ASSETS_EXTENSION_API", "ASSETS_PLUGIN_NAME"]);
    expect(entry.ASSETS_EXTENSION_API).toEqual({ major: 1, minor: 0 });
    expect(entry.ASSETS_PLUGIN_NAME).toBe("@gwenjs/assets");
  });

  it("RB1 runs for the built package and finds nothing", async () => {
    const report = await runPluginConformance({
      packageName: "@gwenjs/assets",
      root,
      factories: [{ export: "createAssetsPlugin" }],
    });
    expect(report.checks).toContain("base-surface");
    expect(report.findings.map((finding) => `${finding.code} ${finding.message}`)).toEqual([]);
  });
});
