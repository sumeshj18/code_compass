import type { Embeddings } from "@langchain/core/embeddings";
import { OllamaEmbeddings } from "@langchain/ollama";
import { OpenAIEmbeddings } from "@langchain/openai";
import { config } from "./env.js";

/**
 * Create the configured LangChain `Embeddings` provider.
 * Switch providers via `AI_PROVIDER` (`ollama` | `openai`).
 */
export function createEmbeddings(): Embeddings {
	if (config.ai.provider === "ollama") {
		return new OllamaEmbeddings({
			baseUrl: config.ai.ollama.baseUrl,
			model: config.ai.ollama.embedModel,
			dimensions: config.ai.embeddingDimensions,
		});
	}

	return new OpenAIEmbeddings({
		apiKey: config.ai.openai.apiKey,
		model: config.ai.openai.embedModel,
		dimensions: config.ai.embeddingDimensions,
	});
}
