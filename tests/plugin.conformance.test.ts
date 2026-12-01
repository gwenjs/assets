import { describePluginConformance } from "@gwenjs/plugin-conformance/vitest";

describePluginConformance({
  packageName: "@gwenjs/assets",
  factories: [{ export: "createAssetsPlugin", invalidOptions: { loaders: { json: 42 } } }],
});
