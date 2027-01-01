import { defineConfig } from "vitest/config";

// Pin the viewer zone so date output is the same on every machine and in CI.
process.env.TZ = "Africa/Lagos";

export default defineConfig({
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    // Turbo runs every package's tests at once. One jsdom worker per core on top of that
    // starves the editor-heavy tests, which then miss the 1s findBy and 5s test limits.
    maxWorkers: 4,
  },
});
