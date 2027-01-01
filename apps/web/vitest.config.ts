import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { poe2DataVirtualModulesPlugin } from "./poe2-data-plugin";

export default defineConfig({
  plugins: [react(), poe2DataVirtualModulesPlugin()],
  test: {
    environment: "node",
    // Leaves room for busy machines. The default of 5 s is too tight for the slowest tests.
    testTimeout: 15_000,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
