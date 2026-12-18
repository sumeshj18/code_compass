import type { Chunk } from "@codecompass/shared";
import type { ReferenceDocument } from "@models/reference.model.js";
import type { SymbolDocument } from "@models/symbol.model.js";

export interface ChunkFilesInput {
	repoId: string;
	localPath: string;
	files: string[];
	commitSha: string;
	onProgress?: (processedCount: number) => void | Promise<void>;
}

export interface ChunkFilesResult {
	chunks: Chunk[];
	symbols: SymbolDocument[];
	references: ReferenceDocument[];
}

export interface Chunker {
	chunkFiles(input: ChunkFilesInput): Promise<ChunkFilesResult>;
}

export function buildSyntheticHeader(
	file: string,
	kind: string,
	symbol: string,
	parent?: string,
): string {
	const parts = [`file ${file}`];
	if (parent) {
		parts.push(`class ${parent}`);
	}
	parts.push(symbol ? `${kind} ${symbol}` : kind);
	return `// ${parts.join(" | ")}`;
}

export function deriveModuleName(relativeFile: string): string {
	const normalized = relativeFile.replaceAll("\\", "/");
	const lastSlash = normalized.lastIndexOf("/");
	if (lastSlash === -1) {
		return "root";
	}
	return normalized.slice(0, lastSlash);
}
