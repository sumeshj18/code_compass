import { API_ROUTES } from "@constants/routes.constants.js";
import { Router } from "express";
import { healthRouter } from "./health.routes.js";
import { jobsRouter } from "./jobs.routes.js";
import { reposRouter } from "./repos.routes.js";

const apiRouter: Router = Router();

apiRouter.use(API_ROUTES.HEALTH, healthRouter);
apiRouter.use(API_ROUTES.REPOS, reposRouter);
apiRouter.use(API_ROUTES.JOBS, jobsRouter);

export { apiRouter };
