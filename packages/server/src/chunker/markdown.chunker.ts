import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Chunk, ChunkKind } from "@codecompass/shared";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import pLimit from "p-limit";
import {
	buildSyntheticHeader,
	type Chunker,
	type ChunkFilesInput,
	type ChunkFilesResult,
	deriveModuleName,
} from "./chunker.interface.js";

export function isNonCodeFile(file: string): boolean {
	const base = path.basename(file).toLowerCase();
	return base.endsWith(".md") || base === "package.json";
}

function getKind(file: string): ChunkKind {
	return path.basename(file).toLowerCase() === "package.json"
		? "json"
		: "markdown";
}

function findLineRange(
	fullText: string,
	chunkText: string,
	searchFrom: number,
): { startLine: number; endLine: number; nextFrom: number } {
	const index = fullText.indexOf(chunkText, searchFrom);
	if (index === -1) {
		return { startLine: 1, endLine: 1, nextFrom: searchFrom };
	}

	const startLine = fullText.slice(0, index).split(/\r?\n/).length;
	const endLine = startLine + chunkText.split(/\r?\n/).length - 1;
	return { startLine, endLine, nextFrom: index + chunkText.length };
}

export class MarkdownChunker implements Chunker {
	private readonly markdownSplitter =
		RecursiveCharacterTextSplitter.fromLanguage("markdown", {
			chunkSize: 1200,
			chunkOverlap: 150,
		});

	private readonly jsonSplitter = new RecursiveCharacterTextSplitter({
		chunkSize: 1200,
		chunkOverlap: 100,
	});

	constructor(private readonly concurrency: number = 4) {}

	async chunkFiles(input: ChunkFilesInput): Promise<ChunkFilesResult> {
		const targetFiles = input.files.filter(isNonCodeFile);
		if (targetFiles.length === 0) {
			return { chunks: [], symbols: [], references: [] };
		}

		const chunks: Chunk[] = [];
		const limit = pLimit(this.concurrency);
		let processed = 0;

		await Promise.all(
			targetFiles.map((relFile) =>
				limit(async () => {
					const normalizedFile = relFile.replaceAll("\\", "/");
					const absPath = path.join(input.localPath, relFile);
					const fullText = await readFile(absPath, "utf-8");
					const kind = getKind(normalizedFile);
					const splitter =
						kind === "markdown" ? this.markdownSplitter : this.jsonSplitter;
					const parts = await splitter.splitText(fullText);
					const moduleName = deriveModuleName(normalizedFile);
					const header = buildSyntheticHeader(
						normalizedFile,
						kind,
						path.basename(normalizedFile),
					);

					let searchFrom = 0;
					for (const part of parts) {
						const trimmed = part.trim();
						if (!trimmed) {
							continue;
						}
						const { startLine, endLine, nextFrom } = findLineRange(
							fullText,
							part,
							searchFrom,
						);
						searchFrom = nextFrom;

						chunks.push({
							repoId: input.repoId,
							file: normalizedFile,
							module: moduleName,
							symbol: path.basename(normalizedFile),
							kind,
							startLine,
							endLine,
							commitSha: input.commitSha,
							imports: [],
							content: trimmed,
							embeddingContent: `${header}\n${trimmed}`,
						});
					}

					processed += 1;
					if (input.onProgress) {
						await input.onProgress(processed);
					}
				}),
			),
		);

		return { chunks, symbols: [], references: [] };
	}
}
