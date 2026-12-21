import { defineConfig } from "tsdown";

export default defineConfig({
  // The server, and the trial of its migrations an update runs before it switches versions.
  entry: ["./src/index.ts", "./src/check-migrations.ts", "./src/companion.ts"],
  format: "esm",
  outDir: "./dist",
  clean: true,
  deps: {
    alwaysBundle: [/@novogent\/.*/],
  },
});
