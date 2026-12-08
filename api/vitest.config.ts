import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "node",
		include: ["**/*.test.ts"],
		exclude: ["node_modules", "dist", "logs/**"],
		// Every test starts from a clean slate: no leaked spies, mocks or env stubs.
		restoreMocks: true,
		unstubEnvs: true,
		// Set before any test file is imported, so modules that read `env` at import time
		// (e.g. the admin service) load. Nothing here connects to a real database.
		env: {
			DATABASE_URL: "postgresql://unused@localhost/unused",
			// The lowest bcrypt cost, so hashing in tests takes milliseconds, not ~200 ms.
			BCRYPT_ROUNDS: "4",
		},
		coverage: {
			provider: "v8",
			include: ["**/*.ts"],
			exclude: [
				"**/*.test.ts",
				"vitest.config.ts",
				// Entrypoints and tooling: exercised by running the app, not by unit tests.
				"index.ts",
				"db/seed.ts",
				"db/migrations/**",
				"config/drizzle.config.ts",
				"config/db.config.ts",
				// Declarations only, no runtime code.
				"db/schema.ts",
				"types/**",
			],
			thresholds: {
				lines: 90,
				functions: 90,
				branches: 90,
				statements: 90,
			},
		},
	},
});
