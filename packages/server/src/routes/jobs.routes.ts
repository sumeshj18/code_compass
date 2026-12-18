import { API_ROUTES } from "@constants/routes.constants.js";
import { getJobById } from "@controllers/jobs.controller.js";
import { Router } from "express";

const jobsRouter: Router = Router();

jobsRouter.get(API_ROUTES.BY_ID, getJobById);

export { jobsRouter };
