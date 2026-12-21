import { z } from "zod";
import {
	JOB_STATUS_VALUES,
	REPO_SOURCE_TYPES,
	REPO_STATUS_VALUES,
} from "../constants/repo.constants.js";

export const repoSourceTypeSchema = z.enum(REPO_SOURCE_TYPES);
export type RepoSourceType = z.infer<typeof repoSourceTypeSchema>;

export const repoStatusSchema = z.enum(REPO_STATUS_VALUES);
export type RepoStatus = z.infer<typeof repoStatusSchema>;

export const createRepoRequestSchema = z
	.object({
		url: z.url().trim().optional(),
		path: z.string().trim().min(1).optional(),
	})
	.refine((data) => Boolean(data.url) !== Boolean(data.path), {
		message: "Provide either 'url' or 'path', but not both",
	});
export type CreateRepoRequest = z.infer<typeof createRepoRequestSchema>;

export const createRepoResponseSchema = z.object({
	repoId: z.string(),
	jobId: z.string(),
});
export type CreateRepoResponse = z.infer<typeof createRepoResponseSchema>;

export const repoSummarySchema = z.object({
	id: z.string(),
	name: z.string(),
	sourceType: repoSourceTypeSchema,
	source: z.string(),
	commitSha: z.string().optional(),
	status: repoStatusSchema,
	fileCount: z.number().int().nonnegative().optional(),
	chunkCount: z.number().int().nonnegative().optional(),
	lastIndexedAt: z.string().optional(),
	createdAt: z.string(),
	updatedAt: z.string(),
});
export type RepoSummary = z.infer<typeof repoSummarySchema>;

export const listReposResponseSchema = z.object({
	repos: z.array(repoSummarySchema),
});
export type ListReposResponse = z.infer<typeof listReposResponseSchema>;

export const syncRepoResponseSchema = z.object({
	repoId: z.string(),
	commitSha: z.string(),
	added: z.number().int().nonnegative(),
	updated: z.number().int().nonnegative(),
	deleted: z.number().int().nonnegative(),
	skipped: z.number().int().nonnegative(),
});
export type SyncRepoResponse = z.infer<typeof syncRepoResponseSchema>;

export const deleteRepoResponseSchema = z.object({
	deleted: z.boolean(),
	repoId: z.string(),
});
export type DeleteRepoResponse = z.infer<typeof deleteRepoResponseSchema>;

export const jobStatusSchema = z.enum(JOB_STATUS_VALUES);
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const jobProgressSchema = z.object({
	processedFiles: z.number().int().nonnegative(),
	totalFiles: z.number().int().nonnegative(),
	chunksCreated: z.number().int().nonnegative().optional(),
});
export type JobProgress = z.infer<typeof jobProgressSchema>;

export const jobResponseSchema = z.object({
	id: z.string(),
	repoId: z.string(),
	status: jobStatusSchema,
	progress: jobProgressSchema,
	error: z.string().optional(),
	createdAt: z.string(),
	updatedAt: z.string(),
});
export type JobResponse = z.infer<typeof jobResponseSchema>;

export const repoFileQuerySchema = z.object({
	path: z.string().trim().min(1),
	startLine: z.coerce.number().int().min(1).optional(),
	endLine: z.coerce.number().int().min(1).optional(),
});
export type RepoFileQuery = z.infer<typeof repoFileQuerySchema>;

export const repoFileResponseSchema = z.object({
	repoId: z.string(),
	file: z.string(),
	totalLines: z.number().int().nonnegative(),
	startLine: z.number().int().min(1),
	endLine: z.number().int().min(1),
	content: z.string(),
});
export type RepoFileResponse = z.infer<typeof repoFileResponseSchema>;
