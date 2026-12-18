import type { Chunk, ChunkFilter, ScoredChunk } from "@codecompass/shared";
import { config } from "@config/env.js";
import type { Embeddings } from "@langchain/core/embeddings";
import { type ChunkDocument, chunksCollection } from "@models/chunk.model.js";
import pLimit from "p-limit";
import type { VectorStore } from "./vector-store.interface.js";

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

					const texts = batch.map(
						(chunk) => chunk.embeddingContent ?? chunk.content,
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
		_query: string,
		_k: number,
		_filter?: ChunkFilter,
		_signal?: AbortSignal,
	): Promise<ScoredChunk[]> {
		throw new Error(
			"Vector search is not implemented yet. Implement hybrid retrieval in the retrieval phase.",
		);
	}

	async deleteByRepo(repoId: string): Promise<void> {
		await chunksCollection().deleteMany({ repoId });
	}

	async deleteByFile(repoId: string, file: string): Promise<void> {
		await chunksCollection().deleteMany({ repoId, file });
	}
}
