import { askRequestSchema } from "@codecompass/shared";
import { config } from "@config/env.js";
import { API_ROUTES } from "@constants/routes.constants.js";
import { askQuestion } from "@controllers/ask.controller.js";
import { validateRequest } from "@middlewares/validate.middleware.js";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

const askRateLimiter = rateLimit({
	windowMs: config.rateLimit.askWindowMs,
	max: config.rateLimit.askMax,
	standardHeaders: true,
	legacyHeaders: false,
	message: {
		error: {
			code: "TOO_MANY_REQUESTS",
			message: "Too many requests to /ask, please try again later",
		},
	},
});

const askRouter: Router = Router();

askRouter.post(
	API_ROUTES.ROOT,
	askRateLimiter,
	validateRequest({ body: askRequestSchema }),
	askQuestion,
);

export { askRouter };
