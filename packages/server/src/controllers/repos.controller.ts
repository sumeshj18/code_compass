import type {
	CreateRepoRequest,
	DeleteRepoResponse,
	ListReposResponse,
	RepoFileQuery,
} from "@codecompass/shared";
import { HTTP_STATUS } from "@constants/http.constants.js";
import {
	deleteIndexedRepository,
	enqueueIndexingJob,
} from "@indexer/indexing.job.js";
import { readIndexedRepoFile } from "@indexer/repo-file.service.js";
import { syncIndexedRepository } from "@indexer/sync.service.js";
import {
	repoRepository,
	toRepoSummary,
} from "@repositories/repo.repository.js";
import type { Request, Response } from "express";

export async function createRepo(req: Request, res: Response): Promise<void> {
	const input = req.body as CreateRepoRequest;
	const result = await enqueueIndexingJob(input);
	res.status(HTTP_STATUS.ACCEPTED).json(result);
}

export async function listRepos(_req: Request, res: Response): Promise<void> {
	const docs = await repoRepository.listAll();
	const payload: ListReposResponse = {
		repos: docs.map(toRepoSummary),
	};
	res.status(HTTP_STATUS.OK).json(payload);
}

export async function syncRepo(req: Request, res: Response): Promise<void> {
	const id = typeof req.params.id === "string" ? req.params.id : "";
	const result = await syncIndexedRepository(id);
	res.status(HTTP_STATUS.OK).json(result);
}

export async function getRepoFile(req: Request, res: Response): Promise<void> {
	const id = typeof req.params.id === "string" ? req.params.id : "";
	const query = req.query as unknown as RepoFileQuery;
	const result = await readIndexedRepoFile(id, query);
	res.status(HTTP_STATUS.OK).json(result);
}

export async function deleteRepo(req: Request, res: Response): Promise<void> {
	const id = typeof req.params.id === "string" ? req.params.id : "";
	await deleteIndexedRepository(id);

	const payload: DeleteRepoResponse = {
		deleted: true,
		repoId: id,
	};
	res.status(HTTP_STATUS.OK).json(payload);
}
