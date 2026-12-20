import { z } from "zod";
import { TOOL_NAME_VALUES } from "../constants/ask.constants.js";

export const toolNameSchema = z.enum(TOOL_NAME_VALUES);
export type ToolName = z.infer<typeof toolNameSchema>;

export const askRequestSchema = z.object({
	repoId: z.string().trim().min(1, "repoId is required"),
	question: z.string().trim().min(1, "question is required"),
	stream: z.boolean().optional().default(false),
});
export type AskRequest = z.infer<typeof askRequestSchema>;

export const citationSchema = z.object({
	file: z.string(),
	startLine: z.number().int().positive(),
	endLine: z.number().int().positive(),
	verified: z.boolean(),
});
export type Citation = z.infer<typeof citationSchema>;

export const toolCallTraceSchema = z.object({
	tool: toolNameSchema,
	input: z.record(z.string(), z.unknown()),
	resultSummary: z.string(),
	durationMs: z.number().nonnegative(),
});
export type ToolCallTrace = z.infer<typeof toolCallTraceSchema>;

export const askResponseSchema = z.object({
	answer: z.string(),
	citations: z.array(citationSchema),
	toolTrace: z.array(toolCallTraceSchema),
});
export type AskResponse = z.infer<typeof askResponseSchema>;

export const askStreamEventSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("token"),
		data: z.string(),
	}),
	z.object({
		type: z.literal("tool_start"),
		tool: toolNameSchema,
		input: z.record(z.string(), z.unknown()),
	}),
	z.object({
		type: z.literal("tool_end"),
		trace: toolCallTraceSchema,
	}),
	z.object({
		type: z.literal("citations"),
		citations: z.array(citationSchema),
	}),
	z.object({
		type: z.literal("done"),
		response: askResponseSchema,
	}),
	z.object({
		type: z.literal("error"),
		message: z.string(),
	}),
]);
export type AskStreamEvent = z.infer<typeof askStreamEventSchema>;
