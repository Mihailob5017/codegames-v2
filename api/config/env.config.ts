import z from "zod";

// Defaults outside production only. The secrets are public (they're in this file), so
// they must never sign a real token: production requires its own values (TD-017).
const DEV_WEB_ORIGIN = "http://localhost:5173";
const DEV_JWT_ACCESS_SECRET = "dev-only-access-secret-never-use-in-production";
const DEV_JWT_REFRESH_SECRET =
	"dev-only-refresh-secret-never-use-in-production";

const PRODUCTION_REQUIRED = [
	"CORS_ORIGINS",
	"JWT_ACCESS_SECRET",
	"JWT_REFRESH_SECRET",
] as const;

const envSchema = z
	.object({
		PORT: z.coerce.number().default(5000),
		NODE_ENV: z
			.enum(["development", "production", "test"])
			.default("development"),
		DATABASE_URL: z.url(),

		RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
		RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
		// How many reverse proxies sit in front of the API. 0 means req.ip is the
		// socket address and X-Forwarded-For is ignored, so it cannot be spoofed.
		TRUST_PROXY: z.coerce.number().int().min(0).default(0),
		// bcrypt work factor: each +1 doubles the time per hash (12 ≈ 200 ms, TD-017).
		BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
		// HS256 secrets for the access and refresh tokens (TD-017). Optional here: a dev
		// default and the production check are applied below.
		JWT_ACCESS_SECRET: z.string().min(32).optional(),
		JWT_REFRESH_SECRET: z.string().min(32).optional(),
		// Comma-separated origins the browser may call the API from (TD-029).
		// Optional here; the default and the production check are applied below.
		CORS_ORIGINS: z
			.string()
			.transform((val) =>
				val
					.split(",")
					.map((origin) => origin.trim())
					.filter(Boolean),
			)
			.pipe(
				z
					.array(
						// A browser's Origin header is always a bare, lowercase origin, so anything else
						// (a trailing slash, a path, uppercase, a non-http scheme) could never match.
						// Zod 4 still runs the refine when the URL check fails, hence the canParse guard.
						z
							.url({
								protocol: /^https?$/,
								error: "CORS origin must be an http:// or https:// URL",
							})
							.refine(
								(origin) =>
									URL.canParse(origin) && new URL(origin).origin === origin,
								{
									message:
										"CORS origin must be a bare origin like http://localhost:5173, with no path or trailing slash",
								},
							),
					)
					.min(1, "Set at least one CORS origin"),
			)
			.optional(),
	})
	.transform((config, ctx) => {
		if (config.NODE_ENV === "production") {
			// The dev fallbacks would let production start, but with the CORS origin every
			// real browser call is blocked, and with a public dev secret anyone can forge a
			// token. Fail at startup instead, and list everything that is missing.
			const missing = PRODUCTION_REQUIRED.filter((key) => !config[key]);
			for (const key of missing) {
				ctx.addIssue({
					code: "custom",
					path: [key],
					message: `${key} must be set in production`,
				});
			}
			if (config.BCRYPT_ROUNDS < 10) {
				ctx.addIssue({
					code: "custom",
					path: ["BCRYPT_ROUNDS"],
					message: "BCRYPT_ROUNDS must be at least 10 in production",
				});
			}
			if (missing.length > 0 || config.BCRYPT_ROUNDS < 10) return z.NEVER;
		}

		const accessSecret = config.JWT_ACCESS_SECRET ?? DEV_JWT_ACCESS_SECRET;
		const refreshSecret = config.JWT_REFRESH_SECRET ?? DEV_JWT_REFRESH_SECRET;

		// With one shared secret an access token would also verify as a refresh token,
		// and the other way round (TD-017). Checked in every environment.
		if (accessSecret === refreshSecret) {
			ctx.addIssue({
				code: "custom",
				path: ["JWT_REFRESH_SECRET"],
				message: "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different",
			});
			return z.NEVER;
		}

		return {
			...config,
			CORS_ORIGINS: config.CORS_ORIGINS ?? [DEV_WEB_ORIGIN],
			JWT_ACCESS_SECRET: accessSecret,
			JWT_REFRESH_SECRET: refreshSecret,
		};
	});

export type EnvConfig = z.infer<typeof envSchema>;

// Parsed once at import time, so every entry point (server, seed, scripts)
// shares the same validated config and fails fast on a bad .env.
export const env: EnvConfig = envSchema.parse(process.env);
