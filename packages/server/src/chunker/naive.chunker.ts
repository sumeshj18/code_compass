import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Chunk, ChunkKind } from "@codecompass/shared";
import {
	type Chunker,
	type ChunkFilesInput,
	type ChunkFilesResult,
	deriveModuleName,
} from "./chunker.interface.js";

const DEFAULT_CHUNK_CHARS = 1200;
const DEFAULT_OVERLAP_CHARS = 200;

function inferNaiveKind(file: string): ChunkKind {
	if (file.endsWith(".md")) {
		return "markdown";
	}
	if (file.endsWith(".json")) {
		return "json";
	}
	return "const";
}

function lineNumberAt(text: string, index: number): number {
	let line = 1;
	const limit = Math.min(index, text.length);
	for (let i = 0; i < limit; i++) {
		if (text.charCodeAt(i) === 10) {
			line += 1;
		}
	}
	return line;
}

/**
 * Baseline fixed-size character chunker (used by the eval harness to compare
 * naive character chunking against AST-aware chunking).
 */
export class NaiveChunker implements Chunker {
	constructor(
		private readonly chunkSizeChars: number = DEFAULT_CHUNK_CHARS,
		private readonly overlapChars: number = DEFAULT_OVERLAP_CHARS,
	) {}

	async chunkFiles(input: ChunkFilesInput): Promise<ChunkFilesResult> {
		const chunks: Chunk[] = [];
		const step = Math.max(1, this.chunkSizeChars - this.overlapChars);
		let processed = 0;

		for (const relFile of input.files) {
			const absPath = path.join(input.localPath, relFile);
			let content: string;
			try {
				content = await readFile(absPath, "utf8");
			} catch {
				processed += 1;
				await input.onProgress?.(processed);
				continue;
			}

			const kind = inferNaiveKind(relFile);
			const moduleName = deriveModuleName(relFile);

			for (let start = 0; start < content.length; start += step) {
				const end = Math.min(content.length, start + this.chunkSizeChars);
				const slice = content.slice(start, end);
				if (slice.trim().length > 0) {
					const startLine = lineNumberAt(content, start);
					const endLine = Math.max(
						startLine,
						lineNumberAt(content, Math.max(start, end - 1)),
					);
					chunks.push({
						repoId: input.repoId,
						file: relFile,
						module: moduleName,
						symbol: "",
						kind,
						startLine,
						endLine,
						commitSha: input.commitSha,
						imports: [],
						content: slice,
						embeddingContent: slice,
					});
				}
				if (end >= content.length) {
					break;
				}
			}

			processed += 1;
			await input.onProgress?.(processed);
		}

		return { chunks, symbols: [], references: [] };
	}
}
