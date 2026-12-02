import { defineConfig } from "vitest/config";
import { availableParallelism } from "node:os";

export default defineConfig({
  resolve: {
    alias: {
      "@": import.meta.dirname,
    },
  },
  test: {
    include: ["lib/**/*.test.ts", "components/**/*.test.{ts,tsx}"],
    environment: "node",
    // DOM-heavy editor suites compete for CPU when each core starts its own worker.
    maxWorkers: Math.min(4, availableParallelism()),
  },
});
