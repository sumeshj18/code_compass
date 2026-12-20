import type { ApiErrorResponse } from "@codecompass/shared";
import { logger } from "@config/logger.js";
import {
	ERROR_CODES,
	ERROR_MESSAGES,
	HTTP_STATUS,
} from "@constants/http.constants.js";
import { AppError } from "@utils/app-error.js";
import type {
	ErrorRequestHandler,
	NextFunction,
	Request,
	Response,
} from "express";
import { ZodError } from "zod";

interface NormalizedError {
	statusCode: number;
	code: string;
	message: string;
	details?: unknown;
}

function isBodyParserSyntaxError(err: unknown): err is SyntaxError & {
	status: number;
	type?: string;
} {
	return (
		err instanceof SyntaxError &&
		"status" in err &&
		typeof err.status === "number" &&
		err.status === HTTP_STATUS.BAD_REQUEST
	);
}

const MAX_HTTP_STATUS_CODE = 599;

function getHttpStatusFromError(err: unknown): number | null {
	if (typeof err !== "object" || err === null) {
		return null;
	}

	const candidate = err as { statusCode?: unknown; status?: unknown };
	const raw =
		typeof candidate.statusCode === "number"
			? candidate.statusCode
			: typeof candidate.status === "number"
				? candidate.status
				: null;

	if (
		raw !== null &&
		raw >= HTTP_STATUS.BAD_REQUEST &&
		raw <= MAX_HTTP_STATUS_CODE
	) {
		return raw;
	}

	return null;
}

function normalizeError(err: unknown): NormalizedError {
	if (err instanceof AppError) {
		if (!err.isOperational) {
			return {
				statusCode: err.statusCode,
				code: ERROR_CODES.INTERNAL_SERVER_ERROR,
				message: ERROR_MESSAGES.INTERNAL_SERVER_ERROR,
			};
		}

		return {
			statusCode: err.statusCode,
			code: err.code,
			message: err.message,
			...(err.details !== undefined ? { details: err.details } : {}),
		};
	}

	if (err instanceof ZodError) {
		return {
			statusCode: HTTP_STATUS.BAD_REQUEST,
			code: ERROR_CODES.VALIDATION_ERROR,
			message: ERROR_MESSAGES.VALIDATION_FAILED,
			details: err.issues.map((issue) => ({
				path: issue.path.join("."),
				message: issue.message,
				code: issue.code,
			})),
		};
	}

	if (isBodyParserSyntaxError(err)) {
		return {
			statusCode: HTTP_STATUS.BAD_REQUEST,
			code: ERROR_CODES.INVALID_JSON,
			message: ERROR_MESSAGES.INVALID_JSON,
		};
	}

	const httpStatus = getHttpStatusFromError(err);
	if (httpStatus !== null && httpStatus < HTTP_STATUS.INTERNAL_SERVER_ERROR) {
		return {
			statusCode: httpStatus,
			code: ERROR_CODES.REQUEST_ERROR,
			message: ERROR_MESSAGES.BAD_REQUEST,
		};
	}

	return {
		statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
		code: ERROR_CODES.INTERNAL_SERVER_ERROR,
		message: ERROR_MESSAGES.INTERNAL_SERVER_ERROR,
	};
}

/**
 * Forward unmatched routes as a structured 404 `AppError`.
 */
export function notFoundHandler(
	req: Request,
	_res: Response,
	next: NextFunction,
): void {
	next(
		AppError.notFound(
			ERROR_MESSAGES.ROUTE_NOT_FOUND(req.method, req.originalUrl),
		),
	);
}

/**
 * Central Express error middleware returning structured JSON error payloads
 * with request IDs and Pino logging.
 */
export const errorHandler: ErrorRequestHandler = (
	err: unknown,
	req: Request,
	res: Response,
	next: NextFunction,
): void => {
	if (res.headersSent) {
		next(err);
		return;
	}

	const normalized = normalizeError(err);
	const requestId = req.id;
	const reqLogger = requestId ? logger.child({ requestId }) : logger;

	if (normalized.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
		reqLogger.error(
			{
				err,
				method: req.method,
				path: req.originalUrl,
				statusCode: normalized.statusCode,
			},
			err instanceof Error ? err.message : normalized.message,
		);
	} else {
		reqLogger.warn(
			{
				...(normalized.code === ERROR_CODES.REQUEST_ERROR ? { err } : {}),
				code: normalized.code,
				method: req.method,
				path: req.originalUrl,
				statusCode: normalized.statusCode,
			},
			normalized.code === ERROR_CODES.REQUEST_ERROR && err instanceof Error
				? err.message
				: normalized.message,
		);
	}

	const payload: ApiErrorResponse = {
		error: {
			code: normalized.code,
			message: normalized.message,
			...(requestId ? { requestId } : {}),
			...(normalized.details !== undefined
				? { details: normalized.details }
				: {}),
		},
	};

	res.status(normalized.statusCode).json(payload);
};
