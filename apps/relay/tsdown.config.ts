import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["./src/index.ts"],
  format: "esm",
  outDir: "./dist",
  clean: true,
  // One file that runs on any machine with Node, with nothing to install beside it.
  deps: { alwaysBundle: [/.*/] },
});
