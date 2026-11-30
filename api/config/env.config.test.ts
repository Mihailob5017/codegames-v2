import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const VALID_DATABASE_URL = "postgresql://user:pass@localhost:5433/codegames";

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
	});

	it("applies defaults for PORT, NODE_ENV, the rate limit, trust proxy and CORS", async () => {
		const env = await loadEnv();

		expect(env).toEqual({
			PORT: 5000,
			NODE_ENV: "development",
			DATABASE_URL: VALID_DATABASE_URL,
			RATE_LIMIT_WINDOW_MS: 900_000,
			RATE_LIMIT_MAX: 100,
			TRUST_PROXY: 0,
			CORS_ORIGINS: ["http://localhost:5173"],
		});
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
			"CORS_ORIGINS",
			"DATABASE_URL",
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
			vi.stubEnv("NODE_ENV", nodeEnv);
			vi.stubEnv("CORS_ORIGINS", "https://codegames.example.com");

			const env = await loadEnv();

			expect(env.NODE_ENV).toBe(nodeEnv);
		},
	);

	it("requires CORS_ORIGINS in production instead of falling back to the dev origin", async () => {
		vi.stubEnv("NODE_ENV", "production");

		await expect(loadEnv()).rejects.toThrow(
			"CORS_ORIGINS must be set in production",
		);
	});

	it("uses the explicit CORS_ORIGINS in production", async () => {
		vi.stubEnv("NODE_ENV", "production");
		vi.stubEnv("CORS_ORIGINS", "https://codegames.example.com");

		const env = await loadEnv();

		expect(env.CORS_ORIGINS).toEqual(["https://codegames.example.com"]);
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
