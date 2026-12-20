import { readFile } from "node:fs/promises";
import path from "node:path";
import { TOOL_NAMES } from "@codecompass/shared";
import { z } from "zod";
import type {
	Tool,
	ToolContext,
	ToolExecutionResult,
} from "./tool.interface.js";

const MAX_READ_LINES = 150;

const readFileInputSchema = z.object({
	file: z.string().min(1).describe("Repository-relative file path"),
	startLine: z.number().int().min(1).optional(),
	endLine: z.number().int().min(1).optional(),
});

export type ReadFileInput = z.infer<typeof readFileInputSchema>;

export function createReadFileTool(): Tool<ReadFileInput> {
	return {
		name: TOOL_NAMES.READ_FILE,
		description:
			"Fetch exact line ranges from a file inside the indexed repository.",
		schema: readFileInputSchema,
		async execute(
			input: ReadFileInput,
			ctx: ToolContext,
		): Promise<ToolExecutionResult> {
			const repoRoot = path.resolve(ctx.localPath);
			const normalizedRel = input.file.replaceAll("\\", "/");
			const absPath = path.resolve(repoRoot, normalizedRel);

			if (
				absPath !== repoRoot &&
				!absPath.startsWith(`${repoRoot}${path.sep}`)
			) {
				return {
					output: `Access denied: "${input.file}" is outside the repository.`,
					summary: "Blocked path traversal",
					retrievedRanges: [],
				};
			}

			let content: string;
			try {
				content = await readFile(absPath, "utf-8");
			} catch {
				return {
					output: `File not found: "${normalizedRel}"`,
					summary: `File not found: ${normalizedRel}`,
					retrievedRanges: [],
				};
			}

			const lines = content.split(/\r?\n/);
			const startLine = Math.min(input.startLine ?? 1, lines.length);
			const requestedEnd =
				input.endLine ?? Math.min(startLine + 80, lines.length);
			const endLine = Math.min(
				requestedEnd,
				startLine + MAX_READ_LINES - 1,
				lines.length,
			);

			if (endLine < startLine) {
				return {
					output: `Invalid line range L${startLine}-L${endLine} for "${normalizedRel}".`,
					summary: "Invalid line range",
					retrievedRanges: [],
				};
			}

			const numbered = lines
				.slice(startLine - 1, endLine)
				.map((line, idx) => `${startLine + idx}: ${line}`)
				.join("\n");

			return {
				output: `[${normalizedRel}:L${startLine}-L${endLine}]\n${numbered}`,
				summary: `Read ${normalizedRel}:L${startLine}-L${endLine}`,
				retrievedRanges: [{ file: normalizedRel, startLine, endLine }],
			};
		},
	};
}
