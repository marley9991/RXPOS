import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(__dirname, "client"),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.join(__dirname, "client/src") } },
  build: { outDir: path.join(__dirname, "dist-client"), emptyOutDir: true },
  server: {
    host: "127.0.0.1",
    proxy: { "/api": "http://127.0.0.1:3001" }
  }
});
