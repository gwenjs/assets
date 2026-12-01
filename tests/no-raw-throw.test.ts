import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { root, sources } from "./support/repo.js";

const RAW = new Set(["Error", "TypeError", "RangeError"]);
const OWN_PREFIX = "ASSETS:";

interface Problem {
  file: string;
  line: number;
  message: string;
}

function scan(file: string): Problem[] {
  const sourceFile = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.ES2022,
    true,
  );
  const problems: Problem[] = [];
  const report = (node: ts.Node, message: string): void => {
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    problems.push({ file: path.basename(file), line, message });
  };
  const visit = (node: ts.Node): void => {
    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      RAW.has(node.expression.text)
    ) {
      report(node, `raw ${node.expression.text}`);
    }
    if (ts.isStringLiteral(node) && /^[A-Z][A-Z0-9_]*:[A-Z][A-Z0-9_]*$/.test(node.text)) {
      if (!node.text.startsWith(OWN_PREFIX)) {
        report(node, `code ${node.text} does not start with ${OWN_PREFIX}`);
      }
    }
    if (ts.isPropertyAssignment(node) && node.name.getText(sourceFile) === "hint") {
      const value = node.initializer;
      if (
        !ts.isConditionalExpression(value) ||
        !value.condition.getText(sourceFile).includes("__GWEN_DEV__")
      ) {
        report(node, "hint is not a __GWEN_DEV__ ternary");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return problems;
}

describe("src error grammar", () => {
  it("src throws only GwenError subclasses, codes are ASSETS:, hints are __GWEN_DEV__ ternaries", () => {
    const srcDir = path.join(root, "src");
    expect(existsSync(path.join(srcDir, "errors.ts")), "src/errors.ts exists").toBe(true);
    expect(sources(srcDir).flatMap(scan)).toEqual([]);
  });
});
