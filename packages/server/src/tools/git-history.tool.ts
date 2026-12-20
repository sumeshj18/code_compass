import { TOOL_NAMES } from "@codecompass/shared";
import { simpleGit } from "simple-git";
import { z } from "zod";
import type {
	Tool,
	ToolContext,
	ToolExecutionResult,
} from "./tool.interface.js";

const gitHistoryInputSchema = z.object({
	file: z
		.string()
		.min(1)
		.optional()
		.describe("Optional repo-relative file path to inspect history for"),
	symbol: z
		.string()
		.min(1)
		.optional()
		.describe("Optional symbol/string to search commit diffs for (-S)"),
	limit: z.number().int().min(1).max(20).optional().default(10),
});

export type GitHistoryInput = z.infer<typeof gitHistoryInputSchema>;

export function createGitHistoryTool(): Tool<GitHistoryInput> {
	return {
		name: TOOL_NAMES.GIT_HISTORY,
		description:
			"Show recent Git commits touching a specific file or symbol (author, date, hash, message).",
		schema: gitHistoryInputSchema,
		async execute(
			input: GitHistoryInput,
			ctx: ToolContext,
		): Promise<ToolExecutionResult> {
			const args = [
				"log",
				`-n${input.limit}`,
				"--pretty=format:%h | %an | %ad | %s",
				"--date=short",
			];

			if (input.symbol) {
				args.push("-S", input.symbol);
			}
			if (input.file) {
				args.push("--", input.file.replaceAll("\\", "/"));
			}

			try {
				const raw = (await simpleGit(ctx.localPath).raw(args)).trim();
				if (!raw) {
					return {
						output: "No matching commits found.",
						summary: "0 commits found",
						retrievedRanges: [],
					};
				}

				const count = raw.split(/\r?\n/).filter(Boolean).length;
				return {
					output: raw,
					summary: `Found ${count} commit(s)`,
					retrievedRanges: [],
				};
			} catch (err) {
				const msg = err instanceof Error ? err.message : "git log failed";
				return {
					output: `Failed to read git history: ${msg}`,
					summary: "git_history error",
					retrievedRanges: [],
				};
			}
		},
	};
}
