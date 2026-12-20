import type { ChunkFilter, ScoredChunk } from "@codecompass/shared";

export interface Retriever {
	retrieve(
		query: string,
		k: number,
		filter?: ChunkFilter,
		signal?: AbortSignal,
	): Promise<ScoredChunk[]>;
}
