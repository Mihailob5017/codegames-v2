import z from "zod";

// The Vite dev server; the CORS default outside production.
const DEV_WEB_ORIGIN = "http://localhost:5173";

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
		if (config.CORS_ORIGINS)
			return { ...config, CORS_ORIGINS: config.CORS_ORIGINS };

		// Falling back to the dev origin in production would start fine but block every
		// browser call from the real frontend, with nothing pointing at the cause.
		if (config.NODE_ENV === "production") {
			ctx.addIssue({
				code: "custom",
				path: ["CORS_ORIGINS"],
				message: "CORS_ORIGINS must be set in production",
			});
			return z.NEVER;
		}

		return { ...config, CORS_ORIGINS: [DEV_WEB_ORIGIN] };
	});

export type EnvConfig = z.infer<typeof envSchema>;

// Parsed once at import time, so every entry point (server, seed, scripts)
// shares the same validated config and fails fast on a bad .env.
export const env: EnvConfig = envSchema.parse(process.env);
