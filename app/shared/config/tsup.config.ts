import { defineConfig, type Options } from "tsup";

const WEBSOCKET_URL = process.env.WEBSOCKET_URL ?? "";
const API_URL = process.env.API_URL ?? "";
// Where clinical data lives: "local" (browser localStorage, for demos and
// development) or "server" (the backend's /api/v1, Postgres).
const DATA_STORAGE = process.env.DATA_STORAGE ?? "local";
if (DATA_STORAGE !== "local" && DATA_STORAGE !== "server") {
  throw new Error(
    `DATA_STORAGE must be "local" or "server", got "${DATA_STORAGE}"`,
  );
}

const define = {
  __WEBSOCKET_URL__: JSON.stringify(WEBSOCKET_URL),
  __API_URL__: JSON.stringify(API_URL),
  __DATA_STORAGE__: JSON.stringify(DATA_STORAGE),
};

export const browserConfig: Options = {
  entry: ["src/index.ts"],
  format: ["esm", "iife"], // Browser-friendly formats
  platform: "browser",
  target: "es2020",
  outDir: "dist/browser",
  dts: false,
  define,
};

export const nodeConfig: Options = {
  entry: ["src/index.ts"],
  format: ["esm", "cjs"], // Node-friendly formats
  platform: "node",
  target: "node22",
  outDir: "dist/node",
  dts: false,
  define,
};

export default defineConfig([nodeConfig, browserConfig]);
