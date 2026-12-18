import { MarkdownChunker } from "@chunker/markdown.chunker.js";
import { TsMorphChunker } from "@chunker/ts-morph.chunker.js";
import {
	type CreateRepoRequest,
	type CreateRepoResponse,
	JOB_STATUS,
	REPO_STATUS,
} from "@codecompass/shared";
import { createEmbeddings } from "@config/ai.js";
import { getMongoClient } from "@config/database.js";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import { JOB_TYPES } from "@constants/db.constants.js";
import { ERROR_MESSAGES } from "@constants/http.constants.js";
import { chunksCollection } from "@models/chunk.model.js";
import { jobRepository } from "@repositories/job.repository.js";
import { MongoVectorStore } from "@repositories/mongo-vector-store.js";
import { referenceRepository } from "@repositories/reference.repository.js";
import { repoRepository } from "@repositories/repo.repository.js";
import { symbolRepository } from "@repositories/symbol.repository.js";
import { AppError } from "@utils/app-error.js";
import { MongoServerError } from "mongodb";
import {
	deriveRepoName,
	listIndexableFiles,
	normalizeRepoSource,
	prepareRepository,
	removeClonedRepository,
} from "./git.client.js";

const PROGRESS_FLUSH_EVERY = 5;

export async function enqueueIndexingJob(
	input: CreateRepoRequest,
): Promise<CreateRepoResponse> {
	const sourceType = input.url ? "url" : "path";
	const rawSource = input.url ?? input.path ?? "";
	const normalizedSource = normalizeRepoSource(sourceType, rawSource);

	const existing = await repoRepository.findBySource(normalizedSource);
	if (existing) {
		throw AppError.conflict(
			ERROR_MESSAGES.REPO_ALREADY_INDEXED(normalizedSource),
		);
	}

	let repoId = "";
	let jobId = "";

	try {
		await getMongoClient().withSession(async (session) => {
			await session.withTransaction(async () => {
				const repoDoc = await repoRepository.create(
					{
						name: deriveRepoName(sourceType, normalizedSource),
						sourceType,
						source: normalizedSource,
						status: REPO_STATUS.PENDING,
					},
					{ session },
				);
				repoId = repoDoc._id ? repoDoc._id.toHexString() : "";

				const jobDoc = await jobRepository.create(
					{
						repoId,
						type: JOB_TYPES.INDEX,
						status: JOB_STATUS.QUEUED,
					},
					{ session },
				);
				jobId = jobDoc._id ? jobDoc._id.toHexString() : "";
			});
		});
	} catch (err) {
		if (err instanceof MongoServerError && err.code === 11000) {
			throw AppError.conflict(
				ERROR_MESSAGES.REPO_ALREADY_INDEXED(normalizedSource),
			);
		}
		throw err;
	}

	void runIndexingJob(repoId, jobId, sourceType, normalizedSource);

	return { repoId, jobId };
}

export async function runIndexingJob(
	repoId: string,
	jobId: string,
	sourceType: "url" | "path",
	source: string,
): Promise<void> {
	const log = logger.child({ repoId, jobId });
	const vectorStore = new MongoVectorStore(createEmbeddings());
	const codeChunker = new TsMorphChunker(
		config.indexer.maxChunkTokens,
		config.indexer.concurrency,
	);
	const nonCodeChunker = new MarkdownChunker(config.indexer.concurrency);

	try {
		await getMongoClient().withSession(async (session) => {
			await session.withTransaction(async () => {
				await repoRepository.update(
					repoId,
					{ status: REPO_STATUS.INDEXING },
					{ session },
				);
				await jobRepository.markRunning(jobId, { session });
			});
		});

		log.info({ sourceType, source }, "Starting repository indexing job");

		const prepared = await prepareRepository(sourceType, source, repoId);
		await repoRepository.update(repoId, {
			localPath: prepared.localPath,
			commitSha: prepared.commitSha,
			name: prepared.name,
		});

		const files = await listIndexableFiles(prepared.localPath);
		await jobRepository.updateProgress(jobId, {
			totalFiles: files.length,
			processedFiles: 0,
			chunksCreated: 0,
		});

		let processedFiles = 0;
		const onFileProcessed = async () => {
			processedFiles += 1;
			if (
				processedFiles % PROGRESS_FLUSH_EVERY === 0 ||
				processedFiles === files.length
			) {
				await jobRepository.updateProgress(jobId, { processedFiles });
			}
		};

		const [codeResult, nonCodeResult] = await Promise.all([
			codeChunker.chunkFiles({
				repoId,
				localPath: prepared.localPath,
				files,
				commitSha: prepared.commitSha,
				onProgress: onFileProcessed,
			}),
			nonCodeChunker.chunkFiles({
				repoId,
				localPath: prepared.localPath,
				files,
				commitSha: prepared.commitSha,
				onProgress: onFileProcessed,
			}),
		]);

		const allChunks = [...codeResult.chunks, ...nonCodeResult.chunks];
		const allSymbols = [...codeResult.symbols, ...nonCodeResult.symbols];
		const allReferences = [
			...codeResult.references,
			...nonCodeResult.references,
		];

		await Promise.all([
			vectorStore.addChunks(allChunks),
			symbolRepository.insertMany(allSymbols),
			referenceRepository.insertMany(allReferences),
		]);

		const finalProgress = {
			processedFiles: files.length,
			totalFiles: files.length,
			chunksCreated: allChunks.length,
		};

		await getMongoClient().withSession(async (session) => {
			await session.withTransaction(async () => {
				await repoRepository.update(
					repoId,
					{
						status: REPO_STATUS.READY,
						commitSha: prepared.commitSha,
						fileCount: files.length,
						chunkCount: allChunks.length,
						lastIndexedAt: new Date(),
					},
					{ session },
				);
				await jobRepository.markCompleted(jobId, finalProgress, { session });
			});
		});

		log.info(
			{
				files: files.length,
				chunks: allChunks.length,
				symbols: allSymbols.length,
				references: allReferences.length,
			},
			"Repository indexing job completed",
		);
	} catch (err) {
		const message =
			err instanceof Error ? err.message : "Unknown indexing error";
		log.error({ err }, "Repository indexing job failed");

		await Promise.allSettled([
			vectorStore.deleteByRepo(repoId),
			symbolRepository.deleteByRepo(repoId),
			referenceRepository.deleteByRepo(repoId),
			repoRepository.update(repoId, { status: REPO_STATUS.FAILED }),
			jobRepository.markFailed(jobId, message),
		]);
	}
}

export async function deleteIndexedRepository(id: string): Promise<void> {
	const repo = await repoRepository.findById(id);
	if (!repo) {
		throw AppError.notFound(`Repository not found: ${id}`);
	}

	await getMongoClient().withSession(async (session) => {
		await session.withTransaction(async () => {
			await chunksCollection().deleteMany({ repoId: id }, { session });
			await symbolRepository.deleteByRepo(id, { session });
			await referenceRepository.deleteByRepo(id, { session });
			await jobRepository.deleteByRepo(id, { session });
			await repoRepository.deleteById(id, { session });
		});
	});

	await removeClonedRepository(repo.sourceType, repo.localPath);
}
