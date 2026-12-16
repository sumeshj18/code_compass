import { config } from "./env.js";
import pino, { type LoggerOptions } from "pino";

export const loggerOptions: LoggerOptions = {
	level: config.service.logLevel,
	timestamp: pino.stdTimeFunctions.isoTime,
	messageKey: "message",
	serializers: {
		err: pino.stdSerializers.err,
	},
	redact: [
		"password",
		"token",
		"authorization",
		"req.headers.authorization",
		"req.headers.cookie",
	],
};

export function createLogger() {
	return pino(loggerOptions);
}

export const logger = createLogger();
