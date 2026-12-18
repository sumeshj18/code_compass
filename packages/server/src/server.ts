import { connectDatabase, disconnectDatabase } from "@config/database.js";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import { ensureDatabaseIndexes } from "@models/indexes.js";
import app from "./app.js";

let server: ReturnType<typeof app.listen> | null = null;
let isShuttingDown = false;

async function startServer(): Promise<void> {
	await connectDatabase();
	await ensureDatabaseIndexes();

	server = app.listen(config.server.port, () => {
		logger.info(`Server is running on port ${config.server.port}`);
	});
}

async function shutdown(signal: string, exitCode = 0): Promise<void> {
	if (isShuttingDown) {
		return;
	}
	isShuttingDown = true;

	logger.info({ signal }, "Shutting down server");

	try {
		if (server) {
			const activeServer = server;
			await new Promise<void>((resolve, reject) => {
				activeServer.close((err?: Error) => {
					if (err) {
						reject(err);
						return;
					}
					resolve();
				});
			});
		}

		await disconnectDatabase();
		process.exit(exitCode);
	} catch (err) {
		logger.error({ err, signal }, "Error during graceful shutdown");
		process.exit(1);
	}
}

process.on("SIGINT", () => {
	void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
	void shutdown("SIGTERM");
});

process.on("unhandledRejection", (reason: unknown) => {
	logger.fatal({ err: reason }, "Unhandled promise rejection");
	void shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err: Error) => {
	logger.fatal({ err }, "Uncaught exception");
	void shutdown("uncaughtException", 1);
});

startServer().catch((err: unknown) => {
	logger.fatal({ err }, "Failed to start server");
	process.exit(1);
});
