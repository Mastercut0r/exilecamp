import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    isolate: false,
    // Leaves room for busy machines. The default of 5 s is too tight for the slowest tests.
    testTimeout: 15_000,
    include: ["src/**/*.test.ts"],
  },
});
