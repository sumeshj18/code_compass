import type { ChunkFilter, ScoredChunk } from "@codecompass/shared";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { VectorStore } from "@repositories/vector-store.interface.js";
import { searchChunksByKeyword } from "./bm25-search.js";
import { rerankChunksWithLlm } from "./reranker.js";
import type { Retriever } from "./retriever.interface.js";
import { reciprocalRankFusion } from "./rrf.js";

function globToRegex(glob: string): RegExp {
	const escaped = glob
		.replace(/[.+^${}()|[\]\\]/g, "\\$&")
		.replace(/\*\*/g, "__DOUBLE_STAR__")
		.replace(/\*/g, "[^/]*")
		.replace(/\?/g, ".")
		.replace(/__DOUBLE_STAR__/g, ".*");
	return new RegExp(`^${escaped}$`);
}

function matchesFileGlob(file: string, fileGlob?: string): boolean {
	if (!fileGlob) {
		return true;
	}
	return globToRegex(fileGlob).test(file);
}

export type RetrievalMode = "hybrid" | "vector";

export class HybridRetriever implements Retriever {
	constructor(
		private readonly vectorStore: VectorStore,
		private readonly chatModel?: BaseChatModel,
		private readonly enableRerank: boolean = config.agent.enableLlmRerank,
		private readonly mode: RetrievalMode = "hybrid",
	) {}

	async retrieve(
		query: string,
		k: number,
		filter?: ChunkFilter,
		signal?: AbortSignal,
	): Promise<ScoredChunk[]> {
		const candidateK = Math.max(k * 4, 20);

		if (this.mode === "vector") {
			const vectorHits = await this.vectorStore.search(
				query,
				candidateK,
				filter,
				signal,
			);
			const filtered = vectorHits.filter((chunk) =>
				matchesFileGlob(chunk.file, filter?.fileGlob),
			);
			if (this.enableRerank && this.chatModel && filtered.length > k) {
				return rerankChunksWithLlm(
					this.chatModel,
					query,
					filtered.slice(0, 20),
					k,
					signal,
				);
			}
			return filtered.slice(0, k);
		}

		const [vectorResult, keywordResult] = await Promise.allSettled([
			this.vectorStore.search(query, candidateK, filter, signal),
			searchChunksByKeyword(query, candidateK, filter, signal),
		]);

		const rankedLists: ScoredChunk[][] = [];
		if (vectorResult.status === "fulfilled") {
			rankedLists.push(vectorResult.value);
		} else {
			logger.warn({ err: vectorResult.reason }, "Vector search failed");
		}

		if (keywordResult.status === "fulfilled") {
			rankedLists.push(keywordResult.value);
		} else {
			logger.warn({ err: keywordResult.reason }, "BM25 keyword search failed");
		}

		if (rankedLists.length === 0) {
			return [];
		}

		const merged = reciprocalRankFusion(rankedLists, 60).filter((chunk) =>
			matchesFileGlob(chunk.file, filter?.fileGlob),
		);

		if (this.enableRerank && this.chatModel && merged.length > k) {
			return rerankChunksWithLlm(
				this.chatModel,
				query,
				merged.slice(0, 20),
				k,
				signal,
			);
		}

		return merged.slice(0, k);
	}
}
