export const HTTP_STATUS = {
	OK: 200,
	CREATED: 201,
	ACCEPTED: 202,
	NO_CONTENT: 204,
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	UNPROCESSABLE_ENTITY: 422,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_SERVER_ERROR: 500,
	SERVICE_UNAVAILABLE: 503,
} as const;

export type HttpStatusCode = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

export const HTTP_HEADERS = {
	REQUEST_ID: "x-request-id",
} as const;

export const ERROR_CODES = {
	BAD_REQUEST: "BAD_REQUEST",
	NOT_FOUND: "NOT_FOUND",
	CONFLICT: "CONFLICT",
	TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
	VALIDATION_ERROR: "VALIDATION_ERROR",
	INVALID_JSON: "INVALID_JSON",
	REQUEST_ERROR: "REQUEST_ERROR",
	INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
} as const;

export const ERROR_NAMES = {
	APP_ERROR: "AppError",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const ERROR_MESSAGES = {
	VALIDATION_FAILED: "Request validation failed",
	INVALID_JSON: "Malformed JSON request body",
	BAD_REQUEST: "Bad request",
	INTERNAL_SERVER_ERROR: "Internal server error",
	ROUTE_NOT_FOUND: (method: string, path: string) =>
		`Route ${method} ${path} not found`,
	REPO_ALREADY_INDEXED: (source: string) =>
		`Repository is already indexed: ${source}`,
} as const;

export const REQUEST_LOG_MESSAGES = {
	COMPLETED: "Request completed",
	CLIENT_ERROR: "Request completed with client error",
	SERVER_ERROR: "Request completed with server error",
} as const;
