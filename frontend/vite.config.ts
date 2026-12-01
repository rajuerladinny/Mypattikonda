import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const api = process.env.API_URL ?? "http://localhost:8000";

export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    proxy: { "/api": api, "/media": api },
  },
});
