import { config } from "@config/env.js";
import { API_ROUTES } from "@constants/routes.constants.js";
import {
	errorHandler,
	notFoundHandler,
} from "@middlewares/error.middleware.js";
import { requestLogger } from "@middlewares/request-logger.middleware.js";
import { healthRouter } from "@routes/health.routes.js";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";

const app: Express = express();

app.use(helmet());
app.use(cors({ origin: config.server.corsOrigins, credentials: true }));
app.use(requestLogger);
app.use(express.json({ limit: "1mb" }));

app.use(API_ROUTES.BASE, healthRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
