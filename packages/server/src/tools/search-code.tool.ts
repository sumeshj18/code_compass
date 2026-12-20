import {
	type ChunkFilter,
	chunkKindSchema,
	TOOL_NAMES,
} from "@codecompass/shared";
import type { Retriever } from "@retrieval/retriever.interface.js";
import { z } from "zod";
import type {
	LineRange,
	Tool,
	ToolContext,
	ToolExecutionResult,
} from "./tool.interface.js";

const MAX_CHUNK_OUTPUT_CHARS = 1600;

const searchCodeInputSchema = z.object({
	query: z.string().min(1).describe("Natural language or keyword search query"),
	k: z.number().int().min(1).max(20).optional(),
	fileGlob: z
		.string()
		.min(1)
		.optional()
		.describe("Optional file path glob filter, e.g. src/routes/**/*.ts"),
	kind: chunkKindSchema
		.optional()
		.describe("Optional symbol kind filter, e.g. function, class, method"),
	module: z
		.string()
		.min(1)
		.optional()
		.describe("Optional module/directory filter, e.g. src/middlewares"),
});

export type SearchCodeInput = z.infer<typeof searchCodeInputSchema>;

export function createSearchCodeTool(
	retriever: Retriever,
): Tool<SearchCodeInput> {
	return {
		name: TOOL_NAMES.SEARCH_CODE,
		description:
			"Hybrid semantic + keyword (BM25) search over the indexed repository code chunks with optional filters.",
		schema: searchCodeInputSchema,
		async execute(
			input: SearchCodeInput,
			ctx: ToolContext,
		): Promise<ToolExecutionResult> {
			const filter: ChunkFilter = {
				repoId: ctx.repoId,
				...(input.fileGlob ? { fileGlob: input.fileGlob } : {}),
				...(input.kind ? { kind: input.kind } : {}),
				...(input.module ? { module: input.module } : {}),
			};

			const chunks = await retriever.retrieve(
				input.query,
				input.k ?? 5,
				filter,
				ctx.signal,
			);

			if (chunks.length === 0) {
				return {
					output: "No matching code chunks found.",
					summary: "0 chunks found",
					retrievedRanges: [],
				};
			}

			const retrievedRanges: LineRange[] = chunks.map((chunk) => ({
				file: chunk.file,
				startLine: chunk.startLine,
				endLine: chunk.endLine,
			}));

			const output = chunks
				.map((chunk, i) => {
					const body =
						chunk.content.length > MAX_CHUNK_OUTPUT_CHARS
							? `${chunk.content.slice(0, MAX_CHUNK_OUTPUT_CHARS)}\n// ... (truncated; use read_file for exact lines)`
							: chunk.content;
					return `[${i + 1}] [${chunk.file}:L${chunk.startLine}-L${chunk.endLine}] (${chunk.kind} ${chunk.symbol}${chunk.parent ? ` in ${chunk.parent}` : ""}, score=${chunk.score.toFixed(4)})\n${body}`;
				})
				.join("\n\n---\n\n");

			return {
				output,
				summary: `Found ${chunks.length} chunk(s)`,
				retrievedRanges,
			};
		},
	};
}
