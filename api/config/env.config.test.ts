import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const VALID_DATABASE_URL = "postgresql://user:pass@localhost:5433/codegames";
const ACCESS_SECRET = "prod-access-secret-at-least-32-characters";
const REFRESH_SECRET = "prod-refresh-secret-at-least-32-characters";

// Everything production requires, so a test can leave out exactly one thing.
const stubProduction = (overrides: Record<string, string | undefined> = {}) => {
	const values = {
		NODE_ENV: "production",
		CORS_ORIGINS: "https://codegames.example.com",
		JWT_ACCESS_SECRET: ACCESS_SECRET,
		JWT_REFRESH_SECRET: REFRESH_SECRET,
		...overrides,
	};
	for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
};

// env.config parses process.env at import time, so each test needs a fresh module.
const loadEnv = async () => {
	vi.resetModules();
	const { env } = await import("./env.config.ts");
	return env;
};

describe("env config", () => {
	beforeEach(() => {
		vi.stubEnv("DATABASE_URL", VALID_DATABASE_URL);
		vi.stubEnv("PORT", undefined);
		vi.stubEnv("NODE_ENV", undefined);
		vi.stubEnv("RATE_LIMIT_WINDOW_MS", undefined);
		vi.stubEnv("RATE_LIMIT_MAX", undefined);
		vi.stubEnv("TRUST_PROXY", undefined);
		vi.stubEnv("CORS_ORIGINS", undefined);
		vi.stubEnv("BCRYPT_ROUNDS", undefined);
		vi.stubEnv("JWT_ACCESS_SECRET", undefined);
		vi.stubEnv("JWT_REFRESH_SECRET", undefined);
	});

	it("applies defaults for every optional setting outside production", async () => {
		const env = await loadEnv();

		expect(env).toEqual({
			PORT: 5000,
			NODE_ENV: "development",
			DATABASE_URL: VALID_DATABASE_URL,
			RATE_LIMIT_WINDOW_MS: 900_000,
			RATE_LIMIT_MAX: 100,
			TRUST_PROXY: 0,
			CORS_ORIGINS: ["http://localhost:5173"],
			BCRYPT_ROUNDS: 12,
			JWT_ACCESS_SECRET: expect.stringMatching(/^.{32,}$/),
			JWT_REFRESH_SECRET: expect.stringMatching(/^.{32,}$/),
		});
	});

	it("uses different dev defaults for the access and refresh secrets", async () => {
		const env = await loadEnv();

		expect(env.JWT_ACCESS_SECRET).not.toBe(env.JWT_REFRESH_SECRET);
	});

	it.each(["development", "production"])(
		"rejects identical access and refresh secrets when NODE_ENV=%s",
		async (nodeEnv) => {
			stubProduction({
				NODE_ENV: nodeEnv,
				JWT_ACCESS_SECRET: ACCESS_SECRET,
				JWT_REFRESH_SECRET: ACCESS_SECRET,
			});

			await expect(loadEnv()).rejects.toThrow(
				"JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different",
			);
		},
	);

	it("rejects a refresh secret that equals the dev access default", async () => {
		const devDefaults = await loadEnv();
		vi.stubEnv("JWT_REFRESH_SECRET", devDefaults.JWT_ACCESS_SECRET);

		await expect(loadEnv()).rejects.toThrow(
			"JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different",
		);
	});

	it("coerces BCRYPT_ROUNDS from a string, because bcrypt treats a string as a salt", async () => {
		vi.stubEnv("BCRYPT_ROUNDS", "4");

		const env = await loadEnv();

		expect(env.BCRYPT_ROUNDS).toBe(4);
	});

	it("parses CORS_ORIGINS as a comma-separated list, trimming spaces and ignoring empty entries", async () => {
		vi.stubEnv(
			"CORS_ORIGINS",
			" http://localhost:5173 , https://codegames.example.com,",
		);

		const env = await loadEnv();

		expect(env.CORS_ORIGINS).toEqual([
			"http://localhost:5173",
			"https://codegames.example.com",
		]);
	});

	it("coerces the rate limit and trust proxy settings from strings", async () => {
		vi.stubEnv("RATE_LIMIT_WINDOW_MS", "60000");
		vi.stubEnv("RATE_LIMIT_MAX", "20");
		vi.stubEnv("TRUST_PROXY", "1");

		const env = await loadEnv();

		expect(env).toMatchObject({
			RATE_LIMIT_WINDOW_MS: 60_000,
			RATE_LIMIT_MAX: 20,
			TRUST_PROXY: 1,
		});
	});

	it("exposes only the variables the API declares, not all of process.env", async () => {
		vi.stubEnv("POSTGRES_PASSWORD", "should-not-leak");

		const env = await loadEnv();

		expect(Object.keys(env).sort()).toEqual([
			"BCRYPT_ROUNDS",
			"CORS_ORIGINS",
			"DATABASE_URL",
			"JWT_ACCESS_SECRET",
			"JWT_REFRESH_SECRET",
			"NODE_ENV",
			"PORT",
			"RATE_LIMIT_MAX",
			"RATE_LIMIT_WINDOW_MS",
			"TRUST_PROXY",
		]);
	});

	it("coerces PORT from a string to a number", async () => {
		vi.stubEnv("PORT", "8080");

		const env = await loadEnv();

		expect(env.PORT).toBe(8080);
	});

	it.each(["development", "production", "test"])(
		"accepts NODE_ENV=%s",
		async (nodeEnv) => {
			stubProduction({ NODE_ENV: nodeEnv });

			const env = await loadEnv();

			expect(env.NODE_ENV).toBe(nodeEnv);
		},
	);

	it.each(["CORS_ORIGINS", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"])(
		"requires %s in production instead of falling back to a dev default",
		async (key) => {
			stubProduction({ [key]: undefined });

			await expect(loadEnv()).rejects.toThrow(
				`${key} must be set in production`,
			);
		},
	);

	it("requires BCRYPT_ROUNDS of at least 10 in production", async () => {
		stubProduction({ BCRYPT_ROUNDS: "9" });

		await expect(loadEnv()).rejects.toThrow(
			"BCRYPT_ROUNDS must be at least 10 in production",
		);
	});

	it("uses the explicit values in production", async () => {
		stubProduction();

		const env = await loadEnv();

		expect(env).toMatchObject({
			CORS_ORIGINS: ["https://codegames.example.com"],
			JWT_ACCESS_SECRET: ACCESS_SECRET,
			JWT_REFRESH_SECRET: REFRESH_SECRET,
			BCRYPT_ROUNDS: 12,
		});
	});

	it.each(["development", "test"])(
		"falls back to the dev web origin when CORS_ORIGINS is unset and NODE_ENV=%s",
		async (nodeEnv) => {
			vi.stubEnv("NODE_ENV", nodeEnv);

			const env = await loadEnv();

			expect(env.CORS_ORIGINS).toEqual(["http://localhost:5173"]);
		},
	);

	it.each([
		["DATABASE_URL is missing", { DATABASE_URL: undefined }],
		["DATABASE_URL is not a URL", { DATABASE_URL: "not a url" }],
		["PORT is not numeric", { PORT: "abc" }],
		["NODE_ENV is unknown", { NODE_ENV: "staging" }],
		// A limit of 0 would reject every request, and an empty value coerces to 0.
		["RATE_LIMIT_MAX is 0", { RATE_LIMIT_MAX: "0" }],
		["RATE_LIMIT_MAX is empty", { RATE_LIMIT_MAX: "" }],
		["RATE_LIMIT_MAX is negative", { RATE_LIMIT_MAX: "-5" }],
		["RATE_LIMIT_MAX is fractional", { RATE_LIMIT_MAX: "1.5" }],
		["RATE_LIMIT_MAX is not numeric", { RATE_LIMIT_MAX: "abc" }],
		["RATE_LIMIT_WINDOW_MS is 0", { RATE_LIMIT_WINDOW_MS: "0" }],
		["RATE_LIMIT_WINDOW_MS is negative", { RATE_LIMIT_WINDOW_MS: "-1000" }],
		["TRUST_PROXY is negative", { TRUST_PROXY: "-1" }],
		// A browser's Origin header never has a path or trailing slash, so these could never match.
		["CORS_ORIGINS is empty", { CORS_ORIGINS: "" }],
		["CORS_ORIGINS is only commas", { CORS_ORIGINS: ", ," }],
		[
			"CORS_ORIGINS has a trailing slash",
			{ CORS_ORIGINS: "http://localhost:5173/" },
		],
		["CORS_ORIGINS has a path", { CORS_ORIGINS: "http://localhost:5173/app" }],
		["CORS_ORIGINS is not a URL", { CORS_ORIGINS: "not-a-url" }],
		["CORS_ORIGINS is not http(s)", { CORS_ORIGINS: "ftp://localhost:5173" }],
		["CORS_ORIGINS is uppercase", { CORS_ORIGINS: "HTTP://LOCALHOST:5173" }],
		// bcrypt only accepts costs 4-31; above 15 a single hash takes seconds.
		["BCRYPT_ROUNDS is below 4", { BCRYPT_ROUNDS: "3" }],
		["BCRYPT_ROUNDS is above 15", { BCRYPT_ROUNDS: "16" }],
		["BCRYPT_ROUNDS is fractional", { BCRYPT_ROUNDS: "10.5" }],
		["BCRYPT_ROUNDS is not numeric", { BCRYPT_ROUNDS: "abc" }],
		// Short HMAC secrets can be brute-forced from a single token.
		["JWT_ACCESS_SECRET is too short", { JWT_ACCESS_SECRET: "too-short" }],
		["JWT_REFRESH_SECRET is too short", { JWT_REFRESH_SECRET: "too-short" }],
		["JWT_ACCESS_SECRET is empty", { JWT_ACCESS_SECRET: "" }],
		[
			"one of several CORS_ORIGINS is invalid",
			{ CORS_ORIGINS: "http://localhost:5173,http://example.com/" },
		],
	])("fails fast when %s", async (_label, overrides) => {
		for (const [key, value] of Object.entries(overrides)) {
			vi.stubEnv(key, value);
		}

		await expect(loadEnv()).rejects.toThrow(z.ZodError);
	});
});
