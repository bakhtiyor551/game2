import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
  },
  optimizeDeps: {
    exclude: ["@babylonjs/havok"],
  },
  // Large map GLBs (~100MB each) live in public/maps
  publicDir: "public",
});
