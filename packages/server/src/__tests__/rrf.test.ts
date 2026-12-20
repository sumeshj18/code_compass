import type { ScoredChunk } from "@codecompass/shared";
import { reciprocalRankFusion } from "@retrieval/rrf.js";
import { describe, expect, it } from "vitest";

function makeChunk(
	id: string,
	file: string,
	symbol: string,
	score = 0.5,
): ScoredChunk {
	return {
		id,
		repoId: "repo-1",
		file,
		module: "src",
		symbol,
		kind: "function",
		startLine: 1,
		endLine: 10,
		commitSha: "abc123",
		imports: [],
		content: `function ${symbol}() {}`,
		score,
	};
}

describe("reciprocalRankFusion", () => {
	it("merges duplicate chunks from multiple lists without duplicating them", () => {
		const a = makeChunk("1", "src/a.ts", "fnA", 0.9);
		const b = makeChunk("2", "src/b.ts", "fnB", 0.7);
		const c = makeChunk("3", "src/c.ts", "fnC", 0.8);

		const merged = reciprocalRankFusion(
			[
				[a, b],
				[b, c],
			],
			60,
		);

		expect(merged).toHaveLength(3);
		expect(merged.map((m) => m.id).sort()).toEqual(["1", "2", "3"]);
	});

	it("ranks a chunk appearing in both lists above one appearing in only one list", () => {
		const onlyVector = makeChunk("1", "src/a.ts", "fnA");
		const inBoth = makeChunk("2", "src/b.ts", "fnB");
		const onlyKeyword = makeChunk("3", "src/c.ts", "fnC");

		const merged = reciprocalRankFusion(
			[
				[onlyVector, inBoth],
				[inBoth, onlyKeyword],
			],
			60,
		);

		expect(merged[0]?.id).toBe("2");
		expect(merged[0]?.score).toBeGreaterThan(merged[1]?.score ?? 0);
	});

	it("respects the limit parameter", () => {
		const list = [
			makeChunk("1", "src/a.ts", "fnA"),
			makeChunk("2", "src/b.ts", "fnB"),
			makeChunk("3", "src/c.ts", "fnC"),
		];

		const merged = reciprocalRankFusion([list], 60, 2);
		expect(merged).toHaveLength(2);
	});
});
