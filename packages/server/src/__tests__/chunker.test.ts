import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NaiveChunker } from "@chunker/naive.chunker.js";
import { TsMorphChunker } from "@chunker/ts-morph.chunker.js";
import { afterEach, describe, expect, it } from "vitest";

const tempDirs: string[] = [];

async function makeTempRepo(files: Record<string, string>): Promise<string> {
	const dir = await mkdtemp(path.join(os.tmpdir(), "cc-chunker-test-"));
	tempDirs.push(dir);
	for (const [rel, content] of Object.entries(files)) {
		const full = path.join(dir, rel);
		await writeFile(full, content, "utf8");
	}
	return dir;
}

afterEach(async () => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) {
			await rm(dir, { recursive: true, force: true });
		}
	}
});

describe("TsMorphChunker", () => {
	it("extracts declarations with JSDoc, synthetic headers, and symbols", async () => {
		const localPath = await makeTempRepo({
			"math.ts": [
				"/** Add two numbers together. */",
				"export function add(a: number, b: number): number {",
				"  return a + b;",
				"}",
				"",
				"export class Calculator {",
				"  sum(x: number, y: number): number {",
				"    return add(x, y);",
				"  }",
				"}",
			].join("\n"),
		});

		const result = await new TsMorphChunker().chunkFiles({
			repoId: "repo-1",
			localPath,
			files: ["math.ts"],
			commitSha: "abc123",
		});

		const addChunk = result.chunks.find(
			(c) => c.symbol === "add" && c.kind === "function",
		);
		expect(addChunk).toBeDefined();
		expect(addChunk?.content).toContain("Add two numbers together.");
		expect(addChunk?.embeddingContent).toContain(
			"// file math.ts | function add",
		);

		const sumChunk = result.chunks.find(
			(c) => c.symbol === "sum" && c.kind === "method",
		);
		expect(sumChunk?.parent).toBe("Calculator");
		expect(sumChunk?.embeddingContent).toContain(
			"// file math.ts | class Calculator | method sum",
		);

		expect(result.symbols.some((s) => s.name === "add")).toBe(true);
		expect(result.symbols.some((s) => s.name === "Calculator")).toBe(true);
	});

	it("returns empty symbols and references for non-code files", async () => {
		const localPath = await makeTempRepo({
			"README.md": "# Hello\n\nSome documentation.",
		});

		const result = await new TsMorphChunker().chunkFiles({
			repoId: "repo-1",
			localPath,
			files: ["README.md"],
			commitSha: "abc123",
		});

		expect(result.chunks).toHaveLength(0);
		expect(result.symbols).toHaveLength(0);
		expect(result.references).toHaveLength(0);
	});
});

describe("NaiveChunker", () => {
	it("splits text into overlapping fixed-size windows with valid line numbers", async () => {
		const lines = Array.from({ length: 40 }, (_, i) => `const x${i} = ${i};`);
		const localPath = await makeTempRepo({
			"sample.ts": lines.join("\n"),
		});

		const result = await new NaiveChunker(120, 20).chunkFiles({
			repoId: "repo-1",
			localPath,
			files: ["sample.ts"],
			commitSha: "def456",
		});

		expect(result.chunks.length).toBeGreaterThan(1);
		expect(result.chunks[0]?.startLine).toBe(1);
		expect(result.chunks[0]?.endLine).toBeGreaterThanOrEqual(1);
		expect(result.symbols).toHaveLength(0);
		expect(result.references).toHaveLength(0);
	});
});
