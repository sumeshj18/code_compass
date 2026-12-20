import type { ScoredChunk } from "@codecompass/shared";

function chunkKey(chunk: ScoredChunk): string {
	return (
		chunk.id ??
		`${chunk.repoId}:${chunk.file}:${chunk.startLine}-${chunk.endLine}:${chunk.symbol}`
	);
}

/**
 * Merge multiple ranked result lists using Reciprocal Rank Fusion (RRF).
 * score(d) = sum(1 / (rrfK + rank_i(d)))
 */
export function reciprocalRankFusion(
	rankedLists: ScoredChunk[][],
	rrfK = 60,
	limit?: number,
): ScoredChunk[] {
	const scores = new Map<string, { chunk: ScoredChunk; score: number }>();

	for (const list of rankedLists) {
		for (let i = 0; i < list.length; i++) {
			const item = list[i];
			if (!item) {
				continue;
			}
			const key = chunkKey(item);
			const contribution = 1 / (rrfK + i + 1);
			const existing = scores.get(key);
			if (existing) {
				existing.score += contribution;
			} else {
				scores.set(key, { chunk: item, score: contribution });
			}
		}
	}

	const merged = [...scores.values()]
		.sort((a, b) => b.score - a.score)
		.map(({ chunk, score }) => ({
			...chunk,
			score,
		}));

	return limit !== undefined ? merged.slice(0, limit) : merged;
}
