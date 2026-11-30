import express from "express";
import type { Express, Router } from "express";
import type { EnvConfig } from "./env.config.ts";
import {
	errorHandler,
	unknownRouteHandler,
} from "../error/error.middleware.ts";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { customLogLevel, logger } from "./logger.config.ts";
import { AppError } from "../error/app-error.ts";
import { adminRoutes } from "../shared/routes.shared.ts";
import cors from "cors";
import type { CorsOptions } from "cors";

// Express routes match case-insensitively and ignore a trailing slash, so
// "/API/v1/admin/Health-Check/" still reaches the health check. Compare the same way,
// or the limiter would count those requests and could report a healthy API as down.
const isHealthCheck = (path: string): boolean =>
	path.toLowerCase().replace(/\/+$/, "") ===
	adminRoutes.healthCheck.toLowerCase();

class ExpressServer {
	private readonly app: Express;
	private readonly env: EnvConfig;
	private serverInstance: ReturnType<Express["listen"]> | null;
	private stopping: Promise<void> | null = null;
	constructor(env: EnvConfig, routes: Router[]) {
		this.env = env;
		this.app = express();
		this.serverInstance = null;
		// Wired up front so the app can be exercised (e.g. by supertest) without listening.
		this.setupMiddleware();
		this.setupRoutes(routes);
		this.setupErrorHandling();
	}
	public getApp(): Express {
		return this.app;
	}

	private setupMiddleware(): void {
		const corsOptions: CorsOptions = {
			origin: this.env.CORS_ORIGINS,
			allowedHeaders: ["Content-Type", "Authorization"],
			exposedHeaders: [
				"Retry-After",
				"X-RateLimit-Limit",
				"X-RateLimit-Remaining",
				"X-RateLimit-Reset",
			],
			methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
			maxAge: 600,
		};

		const { RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX, TRUST_PROXY } = this.env;

		// The rate limiter keys on req.ip, which is only the real client once
		// Express knows how many proxies to look past (TD-028).
		this.app.set("trust proxy", TRUST_PROXY);

		const rateLimiter = rateLimit({
			windowMs: RATE_LIMIT_WINDOW_MS,
			limit: RATE_LIMIT_MAX,
			logger,
			// Uptime monitors poll the health check often; limiting it would report a healthy API as down.
			skip: (req) => isHealthCheck(req.path),
			handler: (_req, _res, next) => {
				next(
					new AppError("TOO_MANY_REQUESTS", {
						message: `Rate limit of ${RATE_LIMIT_MAX} requests per ${RATE_LIMIT_WINDOW_MS / 1000} seconds exceeded`,
					}),
				);
			},
		});

		this.app.use(pinoHttp({ logger, customLogLevel }));
		this.app.use(helmet());
		this.app.use(cors(corsOptions));
		this.app.use(rateLimiter);
		this.app.use(express.json());
	}

	private setupRoutes(routes: Router[]): void {
		routes.forEach((route) => {
			this.app.use(route);
		});
		this.app.use(unknownRouteHandler);
	}

	// Must be registered last so it receives errors from every route and middleware above.
	private setupErrorHandling(): void {
		this.app.use(errorHandler);
	}

	public listen(): void {
		logger.info(
			{ env: this.env.NODE_ENV, port: this.env.PORT },
			"Server started",
		);
		this.serverInstance = this.app.listen(this.env.PORT, () => {
			console.log(`Server is running on port ${this.env.PORT}`);
		});
	}
	public stop(): Promise<void> {
		// A close already in progress (e.g. Ctrl+C pressed twice): wait for that one.
		// Calling server.close() again would fail with ERR_SERVER_NOT_RUNNING.
		if (this.stopping) return this.stopping;

		const server = this.serverInstance;
		// Never listened (e.g. a supertest-only app) or already stopped: nothing to close.
		// Without this the promise would never settle and shutdown would hang.
		if (!server) return Promise.resolve();

		this.stopping = new Promise<void>((resolve, reject) => {
			server.close((err?: Error | null) => {
				this.stopping = null;
				if (err) {
					reject(err);
				} else {
					this.serverInstance = null;
					resolve();
				}
			});
		});
		return this.stopping;
	}
}
export default ExpressServer;
