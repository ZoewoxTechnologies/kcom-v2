// Bundles the API and the workspace packages it imports into one JS file. Node cannot strip
// types from TypeScript under node_modules, where workspace packages resolve in the image.
import { build } from "esbuild";

await build({
  entryPoints: ["src/server.ts"],
  outfile: "dist/server.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  sourcemap: true,
  // Optional native driver that pg loads only when present.
  external: ["pg-native"],
  // Some dependencies are CommonJS and call require() inside the ESM bundle.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
});
