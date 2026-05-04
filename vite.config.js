import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const GENERATION_PROXY_TIMEOUT_MS = 46 * 60 * 1000;

export default defineConfig({
  root: "frontend",
  publicDir: "public",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        timeout: GENERATION_PROXY_TIMEOUT_MS,
        proxyTimeout: GENERATION_PROXY_TIMEOUT_MS
      },
      "/outputs": {
        target: "http://127.0.0.1:8787"
      }
    }
  },
  build: {
    outDir: "dist",
    emptyOutDir: true
  }
});
