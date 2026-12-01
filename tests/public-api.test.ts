import { checkSnapshot } from "@gwenjs/plugin-conformance";
import { describe, expect, it } from "vitest";
import { root } from "./support/repo.js";

describe("@gwenjs/assets public API", () => {
  it("value and type names match public-api.snap.json", async () => {
    const report = await checkSnapshot(root);
    expect(report.findings.map((finding) => `${finding.code} ${finding.message}`)).toEqual([]);
  });
});
