import { API_ROUTES } from "@constants/routes.constants.js";
import { Router } from "express";
import { askRouter } from "./ask.routes.js";
import { healthRouter } from "./health.routes.js";
import { jobsRouter } from "./jobs.routes.js";
import { reposRouter } from "./repos.routes.js";

const apiRouter: Router = Router();

apiRouter.use(API_ROUTES.HEALTH, healthRouter);
apiRouter.use(API_ROUTES.REPOS, reposRouter);
apiRouter.use(API_ROUTES.JOBS, jobsRouter);
apiRouter.use(API_ROUTES.ASK, askRouter);

export { apiRouter };
