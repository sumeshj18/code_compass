import "dotenv/config";

import { validateEnv } from "./validate-env.js";

const env = validateEnv();

export const config = {
	server: {
		port: env.PORT,
		nodeEnv: env.NODE_ENV,
		corsOrigins: env.CORS_ORIGIN.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
	},

	service: {
		logLevel: env.LOG_LEVEL,
	},

	database: {
		url: env.DATABASE_URL,
		serverSelectionTimeoutMs: env.DATABASE_SERVER_SELECTION_TIMEOUT_MS,
	},

	indexer: {
		reposBaseDir: env.REPOS_BASE_DIR,
		allowedLocalRepoRoot: env.ALLOWED_LOCAL_REPO_ROOT,
		concurrency: env.INDEX_CONCURRENCY,
		embedBatchSize: env.EMBED_BATCH_SIZE,
		maxChunkTokens: env.MAX_CHUNK_TOKENS,
	},

	ai: {
		provider: env.AI_PROVIDER,
		chatProvider: env.CHAT_PROVIDER ?? env.AI_PROVIDER,
		embedProvider: env.EMBED_PROVIDER ?? env.AI_PROVIDER,
		embeddingDimensions: env.EMBEDDING_DIMENSIONS,
		ollama: {
			baseUrl: env.OLLAMA_BASE_URL,
			chatModel: env.OLLAMA_CHAT_MODEL,
			embedModel: env.OLLAMA_EMBED_MODEL,
		},
		openai: {
			apiKey: env.OPENAI_API_KEY,
			baseUrl: env.OPENAI_BASE_URL,
			chatModel: env.OPENAI_CHAT_MODEL,
			embedModel: env.OPENAI_EMBED_MODEL,
		},
		gemini: {
			apiKey: env.GEMINI_API_KEY,
			chatModel: env.GEMINI_CHAT_MODEL,
			embedModel: env.GEMINI_EMBED_MODEL,
		},
	},

	agent: {
		maxIterations: env.AGENT_MAX_ITERATIONS,
		timeoutMs: env.AGENT_TIMEOUT_MS,
		enableLlmRerank: env.ENABLE_LLM_RERANK,
	},

	rateLimit: {
		askWindowMs: env.ASK_RATE_LIMIT_WINDOW_MS,
		askMax: env.ASK_RATE_LIMIT_MAX,
	},
} as const;
