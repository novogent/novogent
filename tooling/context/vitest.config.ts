import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Fixture workspaces run git and fork the schema worker; the default 5 s is tight on a busy machine.
    testTimeout: 30_000,
  },
});
