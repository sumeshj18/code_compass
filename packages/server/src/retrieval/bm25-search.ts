import type { ChunkFilter, ScoredChunk } from "@codecompass/shared";
import { SEARCH_INDEXES } from "@constants/db.constants.js";
import { chunksCollection } from "@models/chunk.model.js";
import {
	type ScoredChunkDocument,
	toScoredChunk,
} from "@repositories/mongo-vector-store.js";

/**
 * Keyword (BM25) search against MongoDB Atlas Search (`chunks_text_index`).
 */
export async function searchChunksByKeyword(
	query: string,
	k: number,
	filter?: ChunkFilter,
	signal?: AbortSignal,
): Promise<ScoredChunk[]> {
	if (signal?.aborted) {
		throw signal.reason ?? new Error("Search aborted");
	}

	const filters: Record<string, unknown>[] = [];
	if (filter?.repoId) {
		filters.push({
			equals: { path: "repoId", value: filter.repoId },
		});
	}
	if (filter?.kind) {
		filters.push({
			equals: { path: "kind", value: filter.kind },
		});
	}
	if (filter?.module) {
		filters.push({
			equals: { path: "module", value: filter.module },
		});
	}

	const docs = await chunksCollection()
		.aggregate<ScoredChunkDocument>(
			[
				{
					$search: {
						index: SEARCH_INDEXES.CHUNKS_TEXT,
						compound: {
							must: [
								{
									text: {
										query,
										path: ["symbol", "file", "embeddingContent", "content"],
									},
								},
							],
							...(filters.length > 0 ? { filter: filters } : {}),
						},
					},
				},
				{ $limit: k },
				{
					$project: {
						embedding: 0,
						score: { $meta: "searchScore" },
					},
				},
			],
			signal ? { signal } : undefined,
		)
		.toArray();

	return docs.map(toScoredChunk);
}
