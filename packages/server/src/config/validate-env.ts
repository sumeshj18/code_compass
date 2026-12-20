import { z } from "zod";

const envSchema = z
	.object({
		NODE_ENV: z
			.enum(["development", "testing", "test", "production"])
			.default("development"),

		PORT: z.coerce.number().positive().default(3000),

		CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),

		LOG_LEVEL: z
			.enum(["trace", "debug", "info", "warn", "error", "fatal"])
			.default("info"),

		DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

		DATABASE_SERVER_SELECTION_TIMEOUT_MS: z.coerce
			.number()
			.int()
			.positive()
			.default(5000),

		REPOS_BASE_DIR: z.string().min(1).default("./data/repos"),
		ALLOWED_LOCAL_REPO_ROOT: z.string().min(1).optional(),

		INDEX_CONCURRENCY: z.coerce.number().int().positive().default(4),
		EMBED_BATCH_SIZE: z.coerce.number().int().positive().default(32),
		MAX_CHUNK_TOKENS: z.coerce.number().int().positive().default(1500),

		AI_PROVIDER: z.enum(["ollama", "openai", "gemini"]).default("ollama"),
		CHAT_PROVIDER: z.enum(["ollama", "openai", "gemini"]).optional(),
		EMBED_PROVIDER: z.enum(["ollama", "openai", "gemini"]).optional(),
		OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
		OLLAMA_CHAT_MODEL: z.string().min(1).default("qwen2.5-coder"),
		OLLAMA_EMBED_MODEL: z.string().min(1).default("nomic-embed-text"),

		OPENAI_API_KEY: z.string().min(1).optional(),
		OPENAI_BASE_URL: z.string().url().optional(),
		OPENAI_CHAT_MODEL: z.string().min(1).default("gpt-4o-mini"),
		OPENAI_EMBED_MODEL: z.string().min(1).default("text-embedding-3-small"),

		GEMINI_API_KEY: z.string().min(1).optional(),
		GEMINI_CHAT_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
		GEMINI_EMBED_MODEL: z.string().min(1).default("gemini-embedding-001"),

		EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),

		AGENT_MAX_ITERATIONS: z.coerce.number().int().positive().default(6),
		AGENT_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
		ENABLE_LLM_RERANK: z
			.enum(["true", "false"])
			.default("false")
			.transform((val) => val === "true"),

		ASK_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
		ASK_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
	})
	.superRefine((data, ctx) => {
		const chatProvider = data.CHAT_PROVIDER ?? data.AI_PROVIDER;
		const embedProvider = data.EMBED_PROVIDER ?? data.AI_PROVIDER;
		const usesOpenAi = chatProvider === "openai" || embedProvider === "openai";
		const usesGemini = chatProvider === "gemini" || embedProvider === "gemini";

		if (usesOpenAi && !data.OPENAI_API_KEY) {
			ctx.addIssue({
				code: "custom",
				path: ["OPENAI_API_KEY"],
				message:
					"OPENAI_API_KEY is required when openai is selected as a provider",
			});
		}

		if (usesGemini && !data.GEMINI_API_KEY) {
			ctx.addIssue({
				code: "custom",
				path: ["GEMINI_API_KEY"],
				message:
					"GEMINI_API_KEY is required when gemini is selected as a provider",
			});
		}
	});

export const validateEnv = () => {
	const normalizedEnv = {
		...process.env,
		NODE_ENV:
			process.env.NODE_ENV === "test" ? "testing" : process.env.NODE_ENV,
	};

	const result = envSchema.safeParse(normalizedEnv);

	if (!result.success) {
		console.error("Invalid environment configuration\n");

		for (const issue of result.error.issues) {
			console.error(`${issue.path.join(".")}: ${issue.message}`);
		}

		process.exit(1);
	}

	return result.data;
};

export type Env = z.infer<typeof envSchema>;
