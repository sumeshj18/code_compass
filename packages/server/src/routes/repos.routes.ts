import {
	createRepoRequestSchema,
	repoFileQuerySchema,
} from "@codecompass/shared";
import { API_ROUTES } from "@constants/routes.constants.js";
import {
	createRepo,
	deleteRepo,
	getRepoFile,
	listRepos,
	syncRepo,
} from "@controllers/repos.controller.js";
import { validateRequest } from "@middlewares/validate.middleware.js";
import { Router } from "express";

const reposRouter: Router = Router();

reposRouter.post(
	API_ROUTES.ROOT,
	validateRequest({ body: createRepoRequestSchema }),
	createRepo,
);
reposRouter.get(API_ROUTES.ROOT, listRepos);
reposRouter.get(
	API_ROUTES.FILE,
	validateRequest({ query: repoFileQuerySchema }),
	getRepoFile,
);
reposRouter.post(API_ROUTES.SYNC, syncRepo);
reposRouter.delete(API_ROUTES.BY_ID, deleteRepo);

export { reposRouter };
