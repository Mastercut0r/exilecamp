import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "node",
      // Leaves room for busy machines. The default of 5 s is too tight for the slowest tests.
      testTimeout: 15_000,
      include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    },
  }),
);
