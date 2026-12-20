import {
	type AskResponse,
	type AskStreamEvent,
	REPO_STATUS,
	type ToolCallTrace,
} from "@codecompass/shared";
import { createChatModel, createEmbeddings } from "@config/ai.js";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import {
	type BaseMessage,
	HumanMessage,
	SystemMessage,
	ToolMessage,
} from "@langchain/core/messages";
import { tool as createLangChainTool } from "@langchain/core/tools";
import { MongoVectorStore } from "@repositories/mongo-vector-store.js";
import { repoRepository } from "@repositories/repo.repository.js";
import {
	HybridRetriever,
	type RetrievalMode,
} from "@retrieval/hybrid.retriever.js";
import { createFindReferencesTool } from "@tools/find-references.tool.js";
import { createGetSymbolTool } from "@tools/get-symbol.tool.js";
import { createGitHistoryTool } from "@tools/git-history.tool.js";
import { createReadFileTool } from "@tools/read-file.tool.js";
import { createSearchCodeTool } from "@tools/search-code.tool.js";
import type { LineRange, Tool } from "@tools/tool.interface.js";
import { AppError } from "@utils/app-error.js";
import { verifyCitations } from "./citation-verifier.js";
import { buildAgentSystemPrompt } from "./prompts.js";

export interface RunAgentInput {
	repoId: string;
	repoName?: string;
	localPath: string;
	question: string;
	signal?: AbortSignal;
	onEvent?: (event: AskStreamEvent) => void;
	retrievalMode?: RetrievalMode;
	enableRerank?: boolean;
}

function messageContentToText(content: unknown): string {
	if (typeof content === "string") {
		return content;
	}
	if (Array.isArray(content)) {
		return content
			.map((part) => {
				if (typeof part === "string") {
					return part;
				}
				if (
					typeof part === "object" &&
					part !== null &&
					"text" in part &&
					typeof part.text === "string"
				) {
					return part.text;
				}
				return "";
			})
			.join("");
	}
	return "";
}

export interface AskRepositoryInput {
	repoId: string;
	question: string;
	signal?: AbortSignal;
	onEvent?: (event: AskStreamEvent) => void;
}

export async function askRepositoryQuestion(
	input: AskRepositoryInput,
): Promise<AskResponse> {
	const repo = await repoRepository.findById(input.repoId);
	if (!repo) {
		throw AppError.notFound(`Repository not found: ${input.repoId}`);
	}

	if (repo.status !== REPO_STATUS.READY || !repo.localPath) {
		throw AppError.conflict(
			`Repository is not ready for queries yet (status: ${repo.status})`,
		);
	}

	return runAgentQuestion({
		repoId: input.repoId,
		repoName: repo.name,
		localPath: repo.localPath,
		question: input.question,
		...(input.signal ? { signal: input.signal } : {}),
		...(input.onEvent ? { onEvent: input.onEvent } : {}),
	});
}

export async function runAgentQuestion(
	input: RunAgentInput,
): Promise<AskResponse> {
	const chatModel = createChatModel();
	const vectorStore = new MongoVectorStore(createEmbeddings());
	const retriever = new HybridRetriever(
		vectorStore,
		chatModel,
		input.enableRerank ?? config.agent.enableLlmRerank,
		input.retrievalMode ?? "hybrid",
	);

	const domainTools: Tool<never>[] = [
		createSearchCodeTool(retriever),
		createGetSymbolTool(),
		createFindReferencesTool(),
		createReadFileTool(),
		createGitHistoryTool(),
	] as Tool<never>[];

	const toolMap = new Map<string, Tool<unknown>>();
	for (const t of domainTools) {
		toolMap.set(t.name, t as Tool<unknown>);
	}

	const lcTools = domainTools.map((t) =>
		createLangChainTool(async () => "", {
			name: t.name,
			description: t.description,
			schema: t.schema,
		}),
	);

	const boundModel = chatModel.bindTools
		? chatModel.bindTools(lcTools)
		: chatModel;

	const messages: BaseMessage[] = [
		new SystemMessage(buildAgentSystemPrompt(input.repoName)),
		new HumanMessage(input.question),
	];

	const toolTrace: ToolCallTrace[] = [];
	const seenRanges: LineRange[] = [];
	let rawAnswer = "";

	const maxIterations = config.agent.maxIterations;

	for (let step = 0; step < maxIterations; step++) {
		if (input.signal?.aborted) {
			throw input.signal.reason ?? new Error("Agent request aborted");
		}

		const aiMessage = await boundModel.invoke(
			messages,
			input.signal ? { signal: input.signal } : undefined,
		);
		messages.push(aiMessage);

		const aiText = messageContentToText(aiMessage.content);
		const toolCalls = aiMessage.tool_calls ?? [];

		if (toolCalls.length === 0) {
			rawAnswer = aiText;
			break;
		}

		for (const call of toolCalls) {
			const toolDef = toolMap.get(call.name);
			const callArgs = (call.args ?? {}) as Record<string, unknown>;
			const callId = call.id ?? `call_${step}_${call.name}`;

			if (!toolDef) {
				messages.push(
					new ToolMessage({
						content: `Unknown tool: ${call.name}`,
						tool_call_id: callId,
					}),
				);
				continue;
			}

			input.onEvent?.({
				type: "tool_start",
				tool: toolDef.name,
				input: callArgs,
			});

			const startedAt = performance.now();
			try {
				const parsedInput = toolDef.schema.parse(callArgs);
				const execResult = await toolDef.execute(parsedInput, {
					repoId: input.repoId,
					localPath: input.localPath,
					...(input.signal ? { signal: input.signal } : {}),
				});
				const durationMs =
					Math.round((performance.now() - startedAt) * 100) / 100;

				seenRanges.push(...execResult.retrievedRanges);

				const trace: ToolCallTrace = {
					tool: toolDef.name,
					input: callArgs,
					resultSummary: execResult.summary,
					durationMs,
				};
				toolTrace.push(trace);
				input.onEvent?.({ type: "tool_end", trace });

				messages.push(
					new ToolMessage({
						content: execResult.output,
						tool_call_id: callId,
					}),
				);
			} catch (err) {
				const durationMs =
					Math.round((performance.now() - startedAt) * 100) / 100;
				const errMsg =
					err instanceof Error ? err.message : "Tool execution failed";
				logger.warn({ err, tool: toolDef.name }, "Agent tool execution failed");

				const trace: ToolCallTrace = {
					tool: toolDef.name,
					input: callArgs,
					resultSummary: `Error: ${errMsg}`,
					durationMs,
				};
				toolTrace.push(trace);
				input.onEvent?.({ type: "tool_end", trace });

				messages.push(
					new ToolMessage({
						content: `Tool error: ${errMsg}`,
						tool_call_id: callId,
					}),
				);
			}
		}

		// If this was the final allowed tool step, ask for a concise final answer without tools
		if (step === maxIterations - 1 && !rawAnswer) {
			messages.push(
				new HumanMessage(
					"You have reached the maximum number of tool calls. Provide your best grounded final answer now using only the retrieved evidence and exact [file:Lstart-Lend] citations.",
				),
			);
			const finalMessage = await chatModel.invoke(
				messages,
				input.signal ? { signal: input.signal } : undefined,
			);
			rawAnswer = messageContentToText(finalMessage.content);
		}
	}

	const verified = verifyCitations(rawAnswer, seenRanges);

	if (input.onEvent && verified.answer.length > 0) {
		const tokenChunks = verified.answer.match(/\S+\s*/g) ?? [verified.answer];
		for (const token of tokenChunks) {
			input.onEvent({ type: "token", data: token });
		}
	}

	input.onEvent?.({ type: "citations", citations: verified.citations });

	const response: AskResponse = {
		answer: verified.answer,
		citations: verified.citations,
		toolTrace,
	};

	input.onEvent?.({ type: "done", response });
	return response;
}
