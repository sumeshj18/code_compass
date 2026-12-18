import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

export interface ValidateSchemas {
	body?: ZodType;
	query?: ZodType;
	params?: ZodType;
}

/**
 * Validate `req.body`, `req.query`, and/or `req.params` with Zod schemas.
 * Express 5 forwards thrown `ZodError` instances directly to `errorHandler`.
 */
export function validateRequest(schemas: ValidateSchemas) {
	return (req: Request, _res: Response, next: NextFunction): void => {
		if (schemas.body) {
			req.body = schemas.body.parse(req.body);
		}
		if (schemas.query) {
			schemas.query.parse(req.query);
		}
		if (schemas.params) {
			schemas.params.parse(req.params);
		}
		next();
	};
}
