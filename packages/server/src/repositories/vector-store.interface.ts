import type { Chunk, ChunkFilter, ScoredChunk } from "@codecompass/shared";

export interface VectorStore {
	addChunks(chunks: Chunk[], signal?: AbortSignal): Promise<void>;
	search(
		query: string,
		k: number,
		filter?: ChunkFilter,
		signal?: AbortSignal,
	): Promise<ScoredChunk[]>;
	deleteByRepo(repoId: string): Promise<void>;
	deleteByFile(repoId: string, file: string): Promise<void>;
}
