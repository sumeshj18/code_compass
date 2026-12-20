import type { Chunk, ChunkFilter, ScoredChunk } from "@codecompass/shared";
import { config } from "@config/env.js";
import { SEARCH_INDEXES } from "@constants/db.constants.js";
import type { Embeddings } from "@langchain/core/embeddings";
import { type ChunkDocument, chunksCollection } from "@models/chunk.model.js";
import pLimit from "p-limit";
import type { VectorStore } from "./vector-store.interface.js";

// Keep embedding inputs safely under local models' context limits (e.g. nomic-embed-text 2048 tokens)
const MAX_EMBED_CHARS = 5000;

export interface ScoredChunkDocument extends ChunkDocument {
	score: number;
}

export function toScoredChunk(doc: ScoredChunkDocument): ScoredChunk {
	const { _id, embedding: _embedding, ...rest } = doc;
	return {
		...rest,
		...(_id ? { id: _id.toHexString() } : {}),
		score: doc.score,
	};
}

export class MongoVectorStore implements VectorStore {
	constructor(
		private readonly embeddings: Embeddings,
		private readonly batchSize: number = config.indexer.embedBatchSize,
		private readonly concurrency: number = config.indexer.concurrency,
	) {}

	async addChunks(chunks: Chunk[], signal?: AbortSignal): Promise<void> {
		if (chunks.length === 0) {
			return;
		}

		const batches: Chunk[][] = [];
		for (let i = 0; i < chunks.length; i += this.batchSize) {
			batches.push(chunks.slice(i, i + this.batchSize));
		}

		const limit = pLimit(this.concurrency);
		const collection = chunksCollection();

		await Promise.all(
			batches.map((batch) =>
				limit(async () => {
					if (signal?.aborted) {
						throw signal.reason ?? new Error("Indexing aborted");
					}

					const texts = batch.map((chunk) =>
						(chunk.embeddingContent ?? chunk.content).slice(0, MAX_EMBED_CHARS),
					);
					const vectors = await this.embeddings.embedDocuments(texts);

					if (signal?.aborted) {
						throw signal.reason ?? new Error("Indexing aborted");
					}

					const docs: ChunkDocument[] = batch.map((chunk, index) => {
						const embedding = vectors[index];
						if (!embedding) {
							throw new Error(
								`Missing embedding vector for chunk index ${index}`,
							);
						}

						const { id: _id, ...rest } = chunk;
						return {
							...rest,
							embedding,
						};
					});

					await collection.insertMany(docs);
				}),
			),
		);
	}

	async search(
		query: string,
		k: number,
		filter?: ChunkFilter,
		signal?: AbortSignal,
	): Promise<ScoredChunk[]> {
		if (signal?.aborted) {
			throw signal.reason ?? new Error("Search aborted");
		}

		const queryVector = await this.embeddings.embedQuery(query);
		if (signal?.aborted) {
			throw signal.reason ?? new Error("Search aborted");
		}

		const mongoFilter: Record<string, unknown> = {};
		if (filter?.repoId) {
			mongoFilter.repoId = filter.repoId;
		}
		if (filter?.kind) {
			mongoFilter.kind = filter.kind;
		}
		if (filter?.module) {
			mongoFilter.module = filter.module;
		}

		const numCandidates = Math.max(k * 10, 50);
		const docs = await chunksCollection()
			.aggregate<ScoredChunkDocument>(
				[
					{
						$vectorSearch: {
							index: SEARCH_INDEXES.CHUNKS_VECTOR,
							path: "embedding",
							queryVector,
							numCandidates,
							limit: k,
							...(Object.keys(mongoFilter).length > 0
								? { filter: mongoFilter }
								: {}),
						},
					},
					{
						$project: {
							embedding: 0,
							score: { $meta: "vectorSearchScore" },
						},
					},
				],
				signal ? { signal } : undefined,
			)
			.toArray();

		return docs.map(toScoredChunk);
	}

	async deleteByRepo(repoId: string): Promise<void> {
		await chunksCollection().deleteMany({ repoId });
	}

	async deleteByFile(repoId: string, file: string): Promise<void> {
		await chunksCollection().deleteMany({ repoId, file });
	}
}
