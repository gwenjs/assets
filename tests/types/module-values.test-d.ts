import { defineConfig } from "@gwenjs/app";
import assets from "@gwenjs/assets/module";
import { expectTypeOf, test } from "vitest";

test("the call of the imported module is an entry of modules, typed by AssetsModuleOptions", () => {
  expectTypeOf(defineConfig).toBeCallableWith({ modules: [assets({ release: "release" })] });
  expectTypeOf(defineConfig).toBeCallableWith({ modules: [assets] });
});

test("a wrong option key or type in the call is a type error", () => {
  // @ts-expect-error `loaders` are functions: not an option of the module
  assets({ loaders: {} });
  // @ts-expect-error `release` is "keep" or "release"
  assets({ release: "drop" });
});

test("no package augments the config: a top-level assets section is a type error", () => {
  defineConfig({
    modules: [assets],
    // @ts-expect-error the options of the assets module are the argument of its call
    assets: { release: "release" },
  });
});
