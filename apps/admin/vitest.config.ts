import { defineConfig } from "vitest/config";

// Pin the viewer zone so date output is the same on every machine and in CI.
process.env.TZ = "Africa/Lagos";

export default defineConfig({
  test: { environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
});
