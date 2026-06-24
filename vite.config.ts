import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      name: "BeatCSS",
      fileName: (format) => `beat-css.${format}.js`,
      formats: ["es", "umd"]
    },
    sourcemap: true
  }
});
