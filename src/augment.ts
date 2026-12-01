import type { AssetsModuleOptions } from "./types.js";

declare module "@gwenjs/schema" {
  interface GwenModuleOptions {
    assets?: AssetsModuleOptions;
  }
}
