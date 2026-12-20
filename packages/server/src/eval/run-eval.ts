import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runAgentQuestion } from "@agent/agent.runner.js";
import { isNonCodeFile, MarkdownChunker } from "@chunker/markdown.chunker.js";
import { NaiveChunker } from "@chunker/naive.chunker.js";
import { isCodeFile, TsMorphChunker } from "@chunker/ts-morph.chunker.js";
import type { Chunk } from "@codecompass/shared";
import { createChatModel, createEmbeddings } from "@config/ai.js";
import { connectDatabase, disconnectDatabase } from "@config/database.js";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import { listIndexableFiles } from "@indexer/git.client.js";
import { ensureDatabaseIndexes } from "@models/indexes.js";
import { MongoVectorStore } from "@repositories/mongo-vector-store.js";
import { referenceRepository } from "@repositories/reference.repository.js";
import { symbolRepository } from "@repositories/symbol.repository.js";
import {
	HybridRetriever,
	type RetrievalMode,
} from "@retrieval/hybrid.retriever.js";
import { ObjectId } from "mongodb";
import pLimit from "p-limit";
import { simpleGit } from "simple-git";

interface EvalQuestion {
	q: string;
	expectFiles: string[];
	expectSymbols: string[];
}

interface EvalSuite {
	repo: string;
	ref: string;
	questions: EvalQuestion[];
}

type EvalConfigId = "naive" | "ast" | "ast-hybrid-rerank";

interface EvalConfigSpec {
	id: EvalConfigId;
	label: string;
	chunker: "naive" | "ast";
	retrievalMode: RetrievalMode;
	enableRerank: boolean;
}

interface QuestionResult {
	question: string;
	hitAt5: boolean;
	totalCitations: number;
	validCitations: number;
	answerPassed: boolean;
	latencyMs: number;
	toolCalls: number;
	error?: string;
}

interface ConfigSummary {
	config: EvalConfigSpec;
	totalQuestions: number;
	hitAt5Rate: number;
	citationValidityRate: number;
	answerPassRate: number;
	avgLatencyMs: number;
	avgToolCalls: number;
	errors: number;
	questions: QuestionResult[];
}

const EVAL_CONFIGS: EvalConfigSpec[] = [
	{
		id: "naive",
		label: "1. Naive character chunking",
		chunker: "naive",
		retrievalMode: "vector",
		enableRerank: false,
	},
	{
		id: "ast",
		label: "2. AST chunking",
		chunker: "ast",
		retrievalMode: "vector",
		enableRerank: false,
	},
	{
		id: "ast-hybrid-rerank",
		label: "3. AST chunking + hybrid retrieval + re-rank",
		chunker: "ast",
		retrievalMode: "hybrid",
		enableRerank: true,
	},
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");
const DEFAULT_QUESTIONS_PATH = path.join(REPO_ROOT, "eval", "questions.yaml");
const DEFAULT_RESULTS_MD = path.join(REPO_ROOT, "eval", "results.md");
const DEFAULT_RESULTS_JSON = path.join(REPO_ROOT, "eval", "results.json");

function parseInlineArray(raw: string): string[] {
	const trimmed = raw.trim();
	if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
		throw new Error(`Expected inline YAML array, got: ${raw}`);
	}
	const inner = trimmed.slice(1, -1).trim();
	if (!inner) {
		return [];
	}
	return inner
		.split(",")
		.map((part) => part.trim().replace(/^["']|["']$/g, ""))
		.filter(Boolean);
}

function parseEvalYaml(content: string): EvalSuite {
	let repo = "";
	let ref = "HEAD";
	const questions: EvalQuestion[] = [];
	let current: EvalQuestion | null = null;

	for (const rawLine of content.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#") || line === "questions:") {
			continue;
		}
		if (line.startsWith("repo:")) {
			repo = line.slice("repo:".length).trim();
		} else if (line.startsWith("ref:")) {
			ref = line.slice("ref:".length).trim();
		} else if (line.startsWith("- q:")) {
			if (current) {
				questions.push(current);
			}
			current = {
				q: line
					.slice("- q:".length)
					.trim()
					.replace(/^["']|["']$/g, ""),
				expectFiles: [],
				expectSymbols: [],
			};
		} else if (line.startsWith("expectFiles:") && current) {
			current.expectFiles = parseInlineArray(line.slice("expectFiles:".length));
		} else if (line.startsWith("expectSymbols:") && current) {
			current.expectSymbols = parseInlineArray(
				line.slice("expectSymbols:".length),
			);
		}
	}

	if (current) {
		questions.push(current);
	}

	if (!repo) {
		throw new Error("eval/questions.yaml must specify 'repo'");
	}
	if (questions.length === 0) {
		throw new Error("eval/questions.yaml contains no questions");
	}

	return { repo, ref, questions };
}

function parseArgs(argv: string[]) {
	let configFilter: EvalConfigId | "all" = "all";
	let limit: number | undefined;
	let delayMs = 500;
	let repoPath: string | undefined;
	let keepIndex = false;

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--config" && argv[i + 1]) {
			configFilter = argv[i + 1] as EvalConfigId | "all";
			i += 1;
		} else if (arg === "--limit" && argv[i + 1]) {
			limit = Number.parseInt(argv[i + 1] ?? "", 10);
			i += 1;
		} else if (arg === "--delay-ms" && argv[i + 1]) {
			delayMs = Number.parseInt(argv[i + 1] ?? "", 10);
			i += 1;
		} else if (arg === "--repo-path" && argv[i + 1]) {
			repoPath = path.resolve(argv[i + 1] ?? "");
			i += 1;
		} else if (arg === "--keep-index") {
			keepIndex = true;
		}
	}

	return { configFilter, limit, delayMs, repoPath, keepIndex };
}

async function sleep(ms: number): Promise<void> {
	if (ms <= 0) {
		return;
	}
	await new Promise((resolve) => setTimeout(resolve, ms));
}

function isDailyQuotaError(err: unknown): boolean {
	if (!(err instanceof Error)) {
		return false;
	}
	return (
		err.message.includes("RequestsPerDay") ||
		err.message.includes("requests per day") ||
		err.message.includes("prepayment credits are depleted")
	);
}

function getRateLimitRetryMs(err: unknown): number | null {
	if (!(err instanceof Error) || isDailyQuotaError(err)) {
		return null;
	}
	const isRateLimit =
		err.message.includes("429") ||
		err.message.includes("Too Many Requests") ||
		err.message.includes("Quota exceeded");
	if (!isRateLimit) {
		return null;
	}
	const match = /retry in ([\d.]+)s/i.exec(err.message);
	const seconds = match?.[1] ? Number.parseFloat(match[1]) : 30;
	return Math.ceil((seconds + 2) * 1000);
}

async function runQuestionWithRetry(
	fn: () => Promise<Awaited<ReturnType<typeof runAgentQuestion>>>,
	maxRetries = 3,
): Promise<Awaited<ReturnType<typeof runAgentQuestion>>> {
	for (let attempt = 0; attempt <= maxRetries; attempt++) {
		try {
			return await fn();
		} catch (err) {
			const retryMs = getRateLimitRetryMs(err);
			if (retryMs === null || attempt === maxRetries) {
				throw err;
			}
			logger.warn(
				{ attempt: attempt + 1, maxRetries, waitSeconds: retryMs / 1000 },
				"Rate-limited by provider, waiting before retry",
			);
			await sleep(retryMs);
		}
	}
	throw new Error("Unreachable retry loop exit");
}

async function ensurePinnedRepo(
	repoUrl: string,
	ref: string,
	overridePath?: string,
): Promise<{ localPath: string; commitSha: string; name: string }> {
	const name =
		repoUrl
			.replace(/\.git$/, "")
			.split("/")
			.filter(Boolean)
			.at(-1) ?? "eval-repo";

	if (overridePath) {
		const commitSha = (await simpleGit(overridePath).revparse(["HEAD"])).trim();
		return { localPath: overridePath, commitSha, name };
	}

	const evalDir = path.join(REPO_ROOT, "packages", "server", "data", "eval");
	const targetDir = path.join(
		evalDir,
		`${name}-${ref.replace(/[^\w.-]/g, "_")}`,
	);

	await mkdir(evalDir, { recursive: true });
	try {
		const sha = (await simpleGit(targetDir).revparse(["HEAD"])).trim();
		logger.info({ targetDir, sha }, "Reusing existing pinned eval repo");
		return { localPath: targetDir, commitSha: sha, name };
	} catch {
		await rm(targetDir, { recursive: true, force: true });
		logger.info({ repoUrl, ref, targetDir }, "Cloning pinned eval repo");
		await simpleGit().clone(repoUrl, targetDir, [
			"--depth",
			"1",
			"--branch",
			ref,
		]);
		const sha = (await simpleGit(targetDir).revparse(["HEAD"])).trim();
		return { localPath: targetDir, commitSha: sha, name };
	}
}

async function indexForConfig(
	spec: EvalConfigSpec,
	repoId: string,
	localPath: string,
	commitSha: string,
	vectorStore: MongoVectorStore,
): Promise<number> {
	const allFiles = await listIndexableFiles(localPath);
	const files = allFiles.filter(
		(file) => !file.includes("test") && !file.includes("__tests__"),
	);

	let chunks: Chunk[] = [];
	if (spec.chunker === "naive") {
		const res = await new NaiveChunker().chunkFiles({
			repoId,
			localPath,
			files,
			commitSha,
		});
		chunks = res.chunks;
	} else {
		const codeFiles = files.filter(isCodeFile);
		const docFiles = files.filter(isNonCodeFile);

		const [codeResult, docResult] = await Promise.all([
			new TsMorphChunker().chunkFiles({
				repoId,
				localPath,
				files: codeFiles,
				commitSha,
			}),
			new MarkdownChunker().chunkFiles({
				repoId,
				localPath,
				files: docFiles,
				commitSha,
			}),
		]);

		chunks = [...codeResult.chunks, ...docResult.chunks];
		if (codeResult.symbols.length > 0) {
			await symbolRepository.insertMany(codeResult.symbols);
		}
		if (codeResult.references.length > 0) {
			await referenceRepository.insertMany(codeResult.references);
		}
	}

	const batchSize = config.indexer.embedBatchSize;
	const limit = pLimit(2);
	const batches: Chunk[][] = [];
	for (let i = 0; i < chunks.length; i += batchSize) {
		batches.push(chunks.slice(i, i + batchSize));
	}

	await Promise.all(
		batches.map((batch) => limit(() => vectorStore.addChunks(batch))),
	);

	return chunks.length;
}

function formatPct(value: number): string {
	return `${(value * 100).toFixed(1)}%`;
}

function buildMarkdownTable(
	suite: EvalSuite,
	summaries: ConfigSummary[],
): string {
	const lines = [
		`# Evaluation Results (${suite.repo} @ ${suite.ref})`,
		"",
		"| Configuration | Hit@5 | Citation Validity | Answer Pass Rate | Avg Latency | Avg Tool Calls |",
		"|---|---:|---:|---:|---:|---:|",
	];

	for (const s of summaries) {
		lines.push(
			`| ${s.config.label} | ${formatPct(s.hitAt5Rate)} | ${formatPct(s.citationValidityRate)} | ${formatPct(s.answerPassRate)} | ${(s.avgLatencyMs / 1000).toFixed(2)}s | ${s.avgToolCalls.toFixed(2)} |`,
		);
	}

	return lines.join("\n");
}

async function runEvalConfig(
	spec: EvalConfigSpec,
	questions: EvalQuestion[],
	localPath: string,
	commitSha: string,
	repoName: string,
	delayMs: number,
	keepIndex: boolean,
): Promise<ConfigSummary> {
	const repoId = new ObjectId().toHexString();
	const vectorStore = new MongoVectorStore(createEmbeddings());
	const chatModel = createChatModel();
	const retriever = new HybridRetriever(
		vectorStore,
		chatModel,
		spec.enableRerank,
		spec.retrievalMode,
	);

	logger.info({ config: spec.id, repoId }, "Indexing eval repository");
	const chunkCount = await indexForConfig(
		spec,
		repoId,
		localPath,
		commitSha,
		vectorStore,
	);
	logger.info({ config: spec.id, chunkCount }, "Finished indexing for eval");

	const results: QuestionResult[] = [];
	try {
		for (let i = 0; i < questions.length; i++) {
			const item = questions[i];
			if (!item) {
				continue;
			}
			logger.info(
				{ config: spec.id, index: i + 1, total: questions.length, q: item.q },
				"Evaluating question",
			);

			const retrieved = await retriever.retrieve(item.q, 5, { repoId });
			const hitAt5 = retrieved.some((chunk) =>
				item.expectFiles.some((expected) => chunk.file.endsWith(expected)),
			);

			let startedAt = performance.now();
			try {
				const response = await runQuestionWithRetry(() => {
					startedAt = performance.now();
					const controller = new AbortController();
					const timer = setTimeout(
						() => controller.abort(new Error("Eval question timeout")),
						config.agent.timeoutMs,
					);
					return runAgentQuestion({
						repoId,
						repoName,
						localPath,
						question: item.q,
						signal: controller.signal,
						retrievalMode: spec.retrievalMode,
						enableRerank: spec.enableRerank,
					}).finally(() => clearTimeout(timer));
				});
				const latencyMs = performance.now() - startedAt;

				const totalCitations = response.citations.length;
				const validCitations = response.citations.filter(
					(c) => c.verified,
				).length;

				const lowerAnswer = response.answer.toLowerCase();
				const touchedFile =
					item.expectFiles.some(
						(file) =>
							response.citations.some((c) => c.file.endsWith(file)) ||
							lowerAnswer.includes(file.toLowerCase()),
					) ||
					item.expectSymbols.some((sym) =>
						lowerAnswer.includes(sym.toLowerCase()),
					);

				results.push({
					question: item.q,
					hitAt5,
					totalCitations,
					validCitations,
					answerPassed: touchedFile,
					latencyMs,
					toolCalls: response.toolTrace.length,
				});
			} catch (err) {
				const latencyMs = performance.now() - startedAt;
				logger.warn(
					{ err, config: spec.id, q: item.q },
					"Eval question failed",
				);
				results.push({
					question: item.q,
					hitAt5,
					totalCitations: 0,
					validCitations: 0,
					answerPassed: false,
					latencyMs,
					toolCalls: 0,
					error: err instanceof Error ? err.message : String(err),
				});
			}

			await sleep(delayMs);
		}
	} finally {
		if (!keepIndex) {
			await vectorStore.deleteByRepo(repoId);
			await symbolRepository.deleteByRepo(repoId);
			await referenceRepository.deleteByRepo(repoId);
		}
	}

	const count = results.length || 1;
	const totalCitations = results.reduce((sum, r) => sum + r.totalCitations, 0);
	const validCitations = results.reduce((sum, r) => sum + r.validCitations, 0);

	return {
		config: spec,
		totalQuestions: results.length,
		hitAt5Rate: results.filter((r) => r.hitAt5).length / count,
		citationValidityRate:
			totalCitations > 0 ? validCitations / totalCitations : 0,
		answerPassRate: results.filter((r) => r.answerPassed).length / count,
		avgLatencyMs: results.reduce((sum, r) => sum + r.latencyMs, 0) / count,
		avgToolCalls: results.reduce((sum, r) => sum + r.toolCalls, 0) / count,
		errors: results.filter((r) => Boolean(r.error)).length,
		questions: results,
	};
}

async function main(): Promise<void> {
	const args = parseArgs(process.argv.slice(2));
	const yamlRaw = await readFile(DEFAULT_QUESTIONS_PATH, "utf8");
	const suite = parseEvalYaml(yamlRaw);
	const questions = args.limit
		? suite.questions.slice(0, args.limit)
		: suite.questions;

	const selectedConfigs =
		args.configFilter === "all"
			? EVAL_CONFIGS
			: EVAL_CONFIGS.filter((c) => c.id === args.configFilter);

	if (selectedConfigs.length === 0) {
		throw new Error(`Unknown --config value: ${args.configFilter}`);
	}

	await connectDatabase();
	await ensureDatabaseIndexes();

	try {
		const { localPath, commitSha, name } = await ensurePinnedRepo(
			suite.repo,
			suite.ref,
			args.repoPath,
		);

		const existingSummaries = new Map<EvalConfigId, ConfigSummary>();
		try {
			const prev = JSON.parse(await readFile(DEFAULT_RESULTS_JSON, "utf8")) as {
				summaries?: ConfigSummary[];
			};
			for (const s of prev.summaries ?? []) {
				existingSummaries.set(s.config.id, s);
			}
		} catch {
			// No previous results file yet
		}

		for (const spec of selectedConfigs) {
			const summary = await runEvalConfig(
				spec,
				questions,
				localPath,
				commitSha,
				name,
				args.delayMs,
				args.keepIndex,
			);
			existingSummaries.set(spec.id, summary);

			const ordered = EVAL_CONFIGS.map((c) =>
				existingSummaries.get(c.id),
			).filter((s): s is ConfigSummary => s !== undefined);
			const markdown = buildMarkdownTable(suite, ordered);
			await writeFile(DEFAULT_RESULTS_MD, `${markdown}\n`, "utf8");
			await writeFile(
				DEFAULT_RESULTS_JSON,
				`${JSON.stringify({ suite: { repo: suite.repo, ref: suite.ref }, summaries: ordered }, null, 2)}\n`,
				"utf8",
			);
		}

		const finalOrdered = EVAL_CONFIGS.map((c) =>
			existingSummaries.get(c.id),
		).filter((s): s is ConfigSummary => s !== undefined);
		console.log(`\n${buildMarkdownTable(suite, finalOrdered)}\n`);
	} finally {
		await disconnectDatabase();
	}
}

main().catch((err) => {
	logger.error({ err }, "Evaluation harness failed");
	process.exit(1);
});
