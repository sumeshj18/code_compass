import { HEALTH_STATUS, type HealthResponse } from "@codecompass/shared";
import { pingDatabase } from "@config/database.js";
import { HTTP_STATUS } from "@constants/http.constants.js";
import { API_ROUTES } from "@constants/routes.constants.js";
import { type Request, type Response, Router } from "express";

const healthRouter: Router = Router();

healthRouter.get(API_ROUTES.HEALTH, async (_req: Request, res: Response) => {
	const dbHealthy = await pingDatabase();
	const statusCode = dbHealthy
		? HTTP_STATUS.OK
		: HTTP_STATUS.SERVICE_UNAVAILABLE;

	const payload: HealthResponse = {
		status: dbHealthy
			? HEALTH_STATUS.SERVICE.OK
			: HEALTH_STATUS.SERVICE.DEGRADED,
		database: dbHealthy
			? HEALTH_STATUS.DATABASE.CONNECTED
			: HEALTH_STATUS.DATABASE.DISCONNECTED,
		timestamp: new Date().toISOString(),
	};

	res.status(statusCode).json(payload);
});

export { healthRouter };
