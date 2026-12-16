import { randomUUID } from "node:crypto";
import { logger } from "@config/logger.js";
import {
	HTTP_HEADERS,
	HTTP_STATUS,
	REQUEST_LOG_MESSAGES,
} from "@constants/http.constants.js";
import type { NextFunction, Request, Response } from "express";

/**
 * Attach a unique request ID (`x-request-id`), bind a child Pino logger,
 * and emit a structured completion log line when the response finishes.
 */
export function requestLogger(
	req: Request,
	res: Response,
	next: NextFunction,
): void {
	const incomingId = req.header(HTTP_HEADERS.REQUEST_ID)?.trim();
	const requestId =
		incomingId && incomingId.length > 0 ? incomingId : randomUUID();
	const startTime = performance.now();
	const reqLogger = logger.child({ requestId });

	req.id = requestId;
	res.setHeader(HTTP_HEADERS.REQUEST_ID, requestId);

	res.on("finish", () => {
		const durationMs = Math.round((performance.now() - startTime) * 100) / 100;
		const logFields = {
			method: req.method,
			path: req.originalUrl,
			statusCode: res.statusCode,
			durationMs,
		};

		if (res.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
			reqLogger.error(logFields, REQUEST_LOG_MESSAGES.SERVER_ERROR);
		} else if (res.statusCode >= HTTP_STATUS.BAD_REQUEST) {
			reqLogger.warn(logFields, REQUEST_LOG_MESSAGES.CLIENT_ERROR);
		} else {
			reqLogger.info(logFields, REQUEST_LOG_MESSAGES.COMPLETED);
		}
	});

	next();
}
