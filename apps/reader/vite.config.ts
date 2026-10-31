import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // AI requests go to our own server (npm run server), never to a provider.
    proxy: { "/api": { target: "http://localhost:8787", rewrite: (path) => path.replace(/^\/api/, "") } },
    port: 5175,
    strictPort: true,
  },
  preview: { port: 5175, strictPort: true },
});
