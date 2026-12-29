// A file of this package, so that `pictures.ts` never imports lazily a package that a renderer of the
// game imports at once: the bundler warns about that in each build.
export { forgetPicture, pictureOf } from "@gwenjs/renderer-core";
