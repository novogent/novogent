import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The app is served under its own address in Novogent, so every file it loads is named relative to
// the page: keep `base` as it is.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { outDir: "dist", sourcemap: false },
});
