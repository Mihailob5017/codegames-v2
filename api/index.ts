import ExpressServer from "./config/express.config.ts";

import { env } from "./config/env.config.ts";
import { logger } from "./config/logger.config.ts";

import adminRouter from "./admin/admin.route.ts";
import authRouter from "./auth/auth.route.ts";

const server = new ExpressServer(env, [adminRouter, authRouter]);

server.listen();

const shutdown = async () => {
	try {
		await server.stop();
		process.exit(0);
	} catch (err) {
		// A signal handler has no caller to pass this to: log it and exit non-zero,
		// so the failure is visible instead of an unhandled rejection.
		logger.error({ err }, "Graceful shutdown failed");
		process.exit(1);
	}
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
