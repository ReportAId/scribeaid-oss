import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

const backendTarget = process.env.DEV_BACKEND_URL ?? "http://localhost:8099";

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), tsconfigPaths(), react()],
  server: {
    proxy: {
      "/api": backendTarget,
      "/ws": {
        target: backendTarget,
        ws: true,
      },
    },
  },
});
