import { defineConfig } from "tsdown";

export default defineConfig({
  // The server, and what an update runs before it switches versions: the trial of the migrations and
  // the access of a company it transfers.
  entry: [
    "./src/index.ts",
    "./src/check-migrations.ts",
    "./src/adopt-company.ts",
    "./src/companion.ts",
  ],
  format: "esm",
  outDir: "./dist",
  clean: true,
  deps: {
    alwaysBundle: [/@novogent\/.*/],
  },
});
