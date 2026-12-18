import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // The CLI tests start tsx processes and the runner tests run git in fixture trees.
    testTimeout: 30_000,
  },
});
