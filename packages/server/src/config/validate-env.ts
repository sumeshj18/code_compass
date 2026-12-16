import { z } from "zod";

const envSchema = z.object({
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
