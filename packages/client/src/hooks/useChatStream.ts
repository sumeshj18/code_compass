import type { Citation, ToolCallTrace } from "@codecompass/shared";
import { useRef, useState } from "react";
import { streamAskQuestion } from "../api/client";

export interface ChatMessage {
	id: string;
	role: "user" | "assistant";
	content: string;
	citations: Citation[];
	toolTrace: ToolCallTrace[];
	isStreaming?: boolean;
}

export function useChatStream(repoId: string) {
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [isStreaming, setIsStreaming] = useState(false);
	const [activeTool, setActiveTool] = useState<string | null>(null);
	const [latestTrace, setLatestTrace] = useState<ToolCallTrace[]>([]);
	const abortRef = useRef<AbortController | null>(null);

	function stopStream() {
		abortRef.current?.abort();
	}

	async function sendQuestion(rawQuestion: string): Promise<boolean> {
		const trimmed = rawQuestion.trim();
		if (!trimmed || !repoId || isStreaming) {
			return false;
		}

		setErrorMsg(null);
		setActiveTool(null);
		setLatestTrace([]);

		const userMsgId = crypto.randomUUID();
		const assistantMsgId = crypto.randomUUID();

		setMessages((prev) => [
			...prev,
			{
				id: userMsgId,
				role: "user",
				content: trimmed,
				citations: [],
				toolTrace: [],
			},
			{
				id: assistantMsgId,
				role: "assistant",
				content: "",
				citations: [],
				toolTrace: [],
				isStreaming: true,
			},
		]);

		const controller = new AbortController();
		abortRef.current = controller;
		setIsStreaming(true);

		try {
			await streamAskQuestion(
				repoId,
				trimmed,
				(event) => {
					if (event.type === "tool_start") {
						setActiveTool(event.tool);
					} else if (event.type === "tool_end") {
						setActiveTool(null);
						setLatestTrace((prev) => [...prev, event.trace]);
						setMessages((prev) =>
							prev.map((m) =>
								m.id === assistantMsgId
									? { ...m, toolTrace: [...m.toolTrace, event.trace] }
									: m,
							),
						);
					} else if (event.type === "token") {
						setMessages((prev) =>
							prev.map((m) =>
								m.id === assistantMsgId
									? { ...m, content: m.content + event.data }
									: m,
							),
						);
					} else if (event.type === "citations") {
						setMessages((prev) =>
							prev.map((m) =>
								m.id === assistantMsgId
									? { ...m, citations: event.citations }
									: m,
							),
						);
					} else if (event.type === "error") {
						setErrorMsg(event.message);
					} else if (event.type === "done") {
						setActiveTool(null);
						setMessages((prev) =>
							prev.map((m) =>
								m.id === assistantMsgId
									? {
											...m,
											content: event.response.answer,
											citations: event.response.citations,
											toolTrace: event.response.toolTrace,
											isStreaming: false,
										}
									: m,
							),
						);
						setLatestTrace(event.response.toolTrace);
					}
				},
				controller.signal,
			);
			return true;
		} catch (err) {
			if (!controller.signal.aborted) {
				setErrorMsg(
					err instanceof Error ? err.message : "Failed to stream answer",
				);
			}
			setMessages((prev) =>
				prev.map((m) =>
					m.id === assistantMsgId ? { ...m, isStreaming: false } : m,
				),
			);
			return false;
		} finally {
			setIsStreaming(false);
			setActiveTool(null);
			abortRef.current = null;
		}
	}

	return {
		messages,
		errorMsg,
		isStreaming,
		activeTool,
		latestTrace,
		sendQuestion,
		stopStream,
	};
}
