import { defineConfig } from "vite";

// base "./" makes the built game work from any folder (e.g. a GitHub Pages project page)
export default defineConfig({
  base: "./",
  build: { chunkSizeWarningLimit: 2000 },
});
