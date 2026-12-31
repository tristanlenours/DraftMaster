import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      exclude: ["src/**/*.d.ts", "src/ai/**"],
      include: ["src/**/*.ts"],
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      reportsDirectory: "coverage",
      thresholds: {
        branches: 65,
        functions: 85,
        lines: 80,
        statements: 80,
      },
    },
    include: ["tests/{unit,contract,integration}/**/*.test.ts"],
    passWithNoTests: false,
    setupFiles: ["tests/setup/fast-check.ts"],
  },
});
