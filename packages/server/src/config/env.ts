import "dotenv/config";

import { validateEnv } from "./validate-env.js";

const env = validateEnv();

export const config = {
	server: {
		port: env.PORT,
		nodeEnv: env.NODE_ENV,
		corsOrigins: env.CORS_ORIGIN.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
	},

	service: {
		logLevel: env.LOG_LEVEL,
	},

	database: {
		url: env.DATABASE_URL,
		serverSelectionTimeoutMs: env.DATABASE_SERVER_SELECTION_TIMEOUT_MS,
	},
} as const;
