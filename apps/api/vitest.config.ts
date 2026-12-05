import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Each test file spins up in-memory Postgres instances, which can be slow on CI runners.
    hookTimeout: 30_000,
    testTimeout: 30_000,
    // Tests never call Have I Been Pwned; breach-check tests turn it on with fetch mocked.
    env: { PASSWORD_BREACH_CHECK: "false" },
  },
});
