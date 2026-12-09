// `npm run harness`: the real diary screen on synthetic events in this week, served by Vite
// at http://localhost:5199, to see and drive the calendar in a browser (Playwright or by hand).
// `npm run live`: the same server, opening /?app: the whole app on three synthetic diaries, with no passport or folder.
// Not shipped. The bundled build can't be used for this: the `cn` package breaks when bundled into one file outside the app build.
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
export default {
  root: here("."),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": here("../..") } },
  define: { __APP_VERSION__: JSON.stringify("0.0.0-harness"), __BUILT_AT__: JSON.stringify("2026-01-01T00:00:00.000Z") },
  server: { port: 5199, strictPort: true, fs: { allow: [here("../../../..")] } },
};
