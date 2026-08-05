import { defineConfig, type Options } from "tsup";

const WEBSOCKET_URL = process.env.WEBSOCKET_URL ?? "ws://localhost:8099";
const API_URL = process.env.API_URL ?? "http://localhost:8099";

const define = {
  __WEBSOCKET_URL__: `'${WEBSOCKET_URL}'`,
  __API_URL__: `'${API_URL}'`,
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
