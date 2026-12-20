import type { Embeddings } from "@langchain/core/embeddings";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import {
	ChatGoogleGenerativeAI,
	GoogleGenerativeAIEmbeddings,
} from "@langchain/google-genai";
import { ChatOllama, OllamaEmbeddings } from "@langchain/ollama";
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { config } from "./env.js";

/**
 * Create the configured LangChain `Embeddings` provider.
 * Switch providers via `AI_PROVIDER` (`ollama` | `openai` | `gemini`).
 */
export function createEmbeddings(): Embeddings {
	if (config.ai.embedProvider === "ollama") {
		return new OllamaEmbeddings({
			baseUrl: config.ai.ollama.baseUrl,
			model: config.ai.ollama.embedModel,
			dimensions: config.ai.embeddingDimensions,
		});
	}

	if (config.ai.embedProvider === "gemini") {
		return new GoogleGenerativeAIEmbeddings({
			apiKey: config.ai.gemini.apiKey ?? "",
			model: config.ai.gemini.embedModel,
			outputDimensionality: config.ai.embeddingDimensions,
		});
	}

	return new OpenAIEmbeddings({
		apiKey: config.ai.openai.apiKey,
		model: config.ai.openai.embedModel,
		dimensions: config.ai.embeddingDimensions,
		...(config.ai.openai.baseUrl
			? { configuration: { baseURL: config.ai.openai.baseUrl } }
			: {}),
	});
}

/**
 * Create the configured LangChain `BaseChatModel` provider.
 * Switch providers via `AI_PROVIDER` (`ollama` | `openai` | `gemini`).
 */
export function createChatModel(): BaseChatModel {
	if (config.ai.chatProvider === "ollama") {
		return new ChatOllama({
			baseUrl: config.ai.ollama.baseUrl,
			model: config.ai.ollama.chatModel,
			temperature: 0,
		});
	}

	if (config.ai.chatProvider === "gemini") {
		return new ChatGoogleGenerativeAI({
			apiKey: config.ai.gemini.apiKey ?? "",
			model: config.ai.gemini.chatModel,
			temperature: 0,
		});
	}

	return new ChatOpenAI({
		apiKey: config.ai.openai.apiKey,
		model: config.ai.openai.chatModel,
		temperature: 0,
		...(config.ai.openai.baseUrl
			? { configuration: { baseURL: config.ai.openai.baseUrl } }
			: {}),
	});
}
