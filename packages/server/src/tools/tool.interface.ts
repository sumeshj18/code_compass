import type { ToolName } from "@codecompass/shared";
import type { ZodType } from "zod";

export interface LineRange {
	file: string;
	startLine: number;
	endLine: number;
}

export interface ToolContext {
	repoId: string;
	localPath: string;
	signal?: AbortSignal;
}

export interface ToolExecutionResult {
	output: string;
	summary: string;
	retrievedRanges: LineRange[];
}

export interface Tool<TInput = unknown> {
	name: ToolName;
	description: string;
	schema: ZodType<TInput>;
	execute(input: TInput, ctx: ToolContext): Promise<ToolExecutionResult>;
}
