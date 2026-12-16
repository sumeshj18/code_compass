import {
	ERROR_CODES,
	ERROR_MESSAGES,
	ERROR_NAMES,
	HTTP_STATUS,
} from "@constants/http.constants.js";

export interface AppErrorOptions {
	statusCode: number;
	code: string;
	details?: unknown;
	isOperational?: boolean;
	cause?: unknown;
}

/**
 * Operational application error with HTTP status code, machine-readable code,
 * and optional structured details for the global error middleware.
 */
export class AppError extends Error {
	public readonly statusCode: number;
	public readonly code: string;
	public readonly isOperational: boolean;
	public readonly details?: unknown;

	constructor(message: string, options: AppErrorOptions) {
		super(
			message,
			options.cause !== undefined ? { cause: options.cause } : undefined,
		);
		this.name = ERROR_NAMES.APP_ERROR;
		this.statusCode = options.statusCode;
		this.code = options.code;
		this.isOperational = options.isOperational ?? true;
		if (options.details !== undefined) {
			this.details = options.details;
		}
	}

	static badRequest(message: string, details?: unknown): AppError {
		return new AppError(message, {
			statusCode: HTTP_STATUS.BAD_REQUEST,
			code: ERROR_CODES.BAD_REQUEST,
			details,
		});
	}

	static notFound(message: string, details?: unknown): AppError {
		return new AppError(message, {
			statusCode: HTTP_STATUS.NOT_FOUND,
			code: ERROR_CODES.NOT_FOUND,
			details,
		});
	}

	static conflict(message: string, details?: unknown): AppError {
		return new AppError(message, {
			statusCode: HTTP_STATUS.CONFLICT,
			code: ERROR_CODES.CONFLICT,
			details,
		});
	}

	static tooManyRequests(message: string, details?: unknown): AppError {
		return new AppError(message, {
			statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
			code: ERROR_CODES.TOO_MANY_REQUESTS,
			details,
		});
	}

	static internal(
		message: string = ERROR_MESSAGES.INTERNAL_SERVER_ERROR,
		cause?: unknown,
	): AppError {
		return new AppError(message, {
			statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
			code: ERROR_CODES.INTERNAL_SERVER_ERROR,
			isOperational: false,
			cause,
		});
	}
}
