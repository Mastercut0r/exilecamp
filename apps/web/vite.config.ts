import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import {
  poe2DataVirtualModulesPlugin,
  VIRTUAL_GERMAN_SKILL_TEXTS_ID,
  VIRTUAL_TREE_ID,
} from "./poe2-data-plugin";

export default defineConfig({
  plugins: [react(), tailwindcss(), poe2DataVirtualModulesPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes(VIRTUAL_TREE_ID)) return "poe2-tree";
          if (id.includes(VIRTUAL_GERMAN_SKILL_TEXTS_ID)) return "poe2-german-skill-texts";
          if (id.includes("virtual:poe2-")) {
            return "poe2-data";
          }
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
