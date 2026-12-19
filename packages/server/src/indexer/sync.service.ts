import { MarkdownChunker } from "@chunker/markdown.chunker.js";
import { TsMorphChunker } from "@chunker/ts-morph.chunker.js";
import {
	JOB_STATUS,
	REPO_STATUS,
	type SyncRepoResponse,
} from "@codecompass/shared";
import { createEmbeddings } from "@config/ai.js";
import { getMongoClient } from "@config/database.js";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import { JOB_TYPES } from "@constants/db.constants.js";
import { chunksCollection } from "@models/chunk.model.js";
import { jobRepository } from "@repositories/job.repository.js";
import { MongoVectorStore } from "@repositories/mongo-vector-store.js";
import { referenceRepository } from "@repositories/reference.repository.js";
import { repoRepository } from "@repositories/repo.repository.js";
import { symbolRepository } from "@repositories/symbol.repository.js";
import { AppError } from "@utils/app-error.js";
import {
	getChangedFiles,
	listIndexableFiles,
	pullAndGetHead,
} from "./git.client.js";

/**
 * Incrementally sync an already-indexed repository against its last indexed `commitSha`.
 * Removes vectors/symbols/references for deleted, renamed, or modified files and
 * re-embeds only added or updated files.
 */
export async function syncIndexedRepository(
	repoId: string,
): Promise<SyncRepoResponse> {
	const repo = await repoRepository.findById(repoId);
	if (!repo) {
		throw AppError.notFound(`Repository not found: ${repoId}`);
	}

	if (repo.status === REPO_STATUS.INDEXING) {
		throw AppError.conflict(`Repository is currently being indexed: ${repoId}`);
	}

	if (!repo.localPath || !repo.commitSha) {
		throw AppError.conflict(
			`Repository has not completed initial indexing yet: ${repoId}`,
		);
	}

	const previousCommitSha = repo.commitSha;
	const localPath = repo.localPath;
	let jobId = "";

	await getMongoClient().withSession(async (session) => {
		await session.withTransaction(async () => {
			await repoRepository.update(
				repoId,
				{ status: REPO_STATUS.INDEXING },
				{ session },
			);
			const jobDoc = await jobRepository.create(
				{
					repoId,
					type: JOB_TYPES.SYNC,
					status: JOB_STATUS.RUNNING,
				},
				{ session },
			);
			jobId = jobDoc._id ? jobDoc._id.toHexString() : "";
		});
	});

	const log = logger.child({ repoId, jobId });

	try {
		const newCommitSha = await pullAndGetHead(repo.sourceType, localPath);
		const allFiles = await listIndexableFiles(localPath);

		if (newCommitSha === previousCommitSha) {
			const response: SyncRepoResponse = {
				repoId,
				commitSha: newCommitSha,
				added: 0,
				updated: 0,
				deleted: 0,
				skipped: allFiles.length,
			};

			await getMongoClient().withSession(async (session) => {
				await session.withTransaction(async () => {
					await repoRepository.update(
						repoId,
						{ status: REPO_STATUS.READY, lastIndexedAt: new Date() },
						{ session },
					);
					await jobRepository.markCompleted(
						jobId,
						{
							processedFiles: 0,
							totalFiles: 0,
							chunksCreated: 0,
						},
						{ session },
					);
				});
			});

			log.info(response, "Repository already up to date");
			return response;
		}

		const diff = await getChangedFiles(
			localPath,
			previousCommitSha,
			newCommitSha,
		);
		const filesToDelete = [...new Set([...diff.deleted, ...diff.updated])];
		const filesToIndex = [...new Set([...diff.added, ...diff.updated])];

		await jobRepository.updateProgress(jobId, {
			totalFiles: filesToIndex.length,
			processedFiles: 0,
			chunksCreated: 0,
		});

		const vectorStore = new MongoVectorStore(createEmbeddings());

		for (const file of filesToDelete) {
			await vectorStore.deleteByFile(repoId, file);
			await symbolRepository.deleteByFile(repoId, file);
			await referenceRepository.deleteByFile(repoId, file);
		}

		let chunksCreated = 0;
		if (filesToIndex.length > 0) {
			const codeChunker = new TsMorphChunker(
				config.indexer.maxChunkTokens,
				config.indexer.concurrency,
			);
			const nonCodeChunker = new MarkdownChunker(config.indexer.concurrency);

			const [codeResult, nonCodeResult] = await Promise.all([
				codeChunker.chunkFiles({
					repoId,
					localPath,
					files: filesToIndex,
					commitSha: newCommitSha,
				}),
				nonCodeChunker.chunkFiles({
					repoId,
					localPath,
					files: filesToIndex,
					commitSha: newCommitSha,
				}),
			]);

			const newChunks = [...codeResult.chunks, ...nonCodeResult.chunks];
			const newSymbols = [...codeResult.symbols, ...nonCodeResult.symbols];
			const newReferences = [
				...codeResult.references,
				...nonCodeResult.references,
			];
			chunksCreated = newChunks.length;

			await Promise.all([
				vectorStore.addChunks(newChunks),
				symbolRepository.insertMany(newSymbols),
				referenceRepository.insertMany(newReferences),
			]);
		}

		const totalChunks = await chunksCollection().countDocuments({ repoId });
		const skipped = Math.max(0, allFiles.length - filesToIndex.length);

		await getMongoClient().withSession(async (session) => {
			await session.withTransaction(async () => {
				await repoRepository.update(
					repoId,
					{
						status: REPO_STATUS.READY,
						commitSha: newCommitSha,
						fileCount: allFiles.length,
						chunkCount: totalChunks,
						lastIndexedAt: new Date(),
					},
					{ session },
				);
				await jobRepository.markCompleted(
					jobId,
					{
						processedFiles: filesToIndex.length,
						totalFiles: filesToIndex.length,
						chunksCreated,
					},
					{ session },
				);
			});
		});

		const response: SyncRepoResponse = {
			repoId,
			commitSha: newCommitSha,
			added: diff.added.length,
			updated: diff.updated.length,
			deleted: diff.deleted.length,
			skipped,
		};

		log.info(response, "Repository incremental sync completed");
		return response;
	} catch (err) {
		const message = err instanceof Error ? err.message : "Unknown sync error";
		log.error({ err }, "Repository incremental sync failed");

		await Promise.allSettled([
			repoRepository.update(repoId, { status: REPO_STATUS.FAILED }),
			jobRepository.markFailed(jobId, message),
		]);

		throw err;
	}
}
