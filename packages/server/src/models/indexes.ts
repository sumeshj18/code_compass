import { getDatabase } from "@config/database.js";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import { COLLECTIONS, SEARCH_INDEXES } from "@constants/db.constants.js";
import { chunksCollection } from "./chunk.model.js";
import { jobsCollection } from "./job.model.js";
import { referencesCollection } from "./reference.model.js";
import { reposCollection } from "./repo.model.js";
import { symbolsCollection } from "./symbol.model.js";

async function ensureCollectionExists(name: string): Promise<void> {
	const db = getDatabase();
	const existing = await db
		.listCollections({ name }, { nameOnly: true })
		.toArray();
	if (existing.length === 0) {
		await db.createCollection(name);
	}
}

async function ensureSearchIndexes(): Promise<void> {
	await ensureCollectionExists(COLLECTIONS.CHUNKS);
	const chunks = chunksCollection();

	const existingIndexes = await chunks.listSearchIndexes().toArray();
	const existingNames = new Set(existingIndexes.map((idx) => idx.name));

	if (!existingNames.has(SEARCH_INDEXES.CHUNKS_VECTOR)) {
		await chunks.createSearchIndex({
			name: SEARCH_INDEXES.CHUNKS_VECTOR,
			type: "vectorSearch",
			definition: {
				fields: [
					{
						type: "vector",
						path: "embedding",
						numDimensions: config.ai.embeddingDimensions,
						similarity: "cosine",
					},
					{ type: "filter", path: "repoId" },
					{ type: "filter", path: "kind" },
					{ type: "filter", path: "module" },
					{ type: "filter", path: "file" },
				],
			},
		});
		logger.info(
			{ index: SEARCH_INDEXES.CHUNKS_VECTOR },
			"Created MongoDB vector search index",
		);
	}

	if (!existingNames.has(SEARCH_INDEXES.CHUNKS_TEXT)) {
		await chunks.createSearchIndex({
			name: SEARCH_INDEXES.CHUNKS_TEXT,
			type: "search",
			definition: {
				mappings: {
					dynamic: false,
					fields: {
						repoId: { type: "token" },
						kind: { type: "token" },
						module: { type: "token" },
						file: { type: "string" },
						symbol: { type: "string" },
						content: { type: "string" },
						embeddingContent: { type: "string" },
					},
				},
			},
		});
		logger.info(
			{ index: SEARCH_INDEXES.CHUNKS_TEXT },
			"Created MongoDB text search index",
		);
	}
}

/**
 * Create standard B-tree indexes and Atlas Local search/vector indexes on startup.
 */
export async function ensureDatabaseIndexes(): Promise<void> {
	await Promise.all([
		reposCollection().createIndex({ source: 1 }, { unique: true }, {}),
		reposCollection().createIndex({ createdAt: -1 }),
		jobsCollection().createIndex({ repoId: 1, createdAt: -1 }),
		chunksCollection().createIndex({ repoId: 1, file: 1 }),
		symbolsCollection().createIndex({ repoId: 1, name: 1 }),
		symbolsCollection().createIndex({ repoId: 1, file: 1 }),
		referencesCollection().createIndex({ repoId: 1, symbol: 1 }),
		referencesCollection().createIndex({ repoId: 1, file: 1 }),
	]);

	logger.info("Ensured MongoDB standard indexes");

	try {
		await ensureSearchIndexes();
	} catch (err) {
		logger.warn(
			{ err },
			"Could not ensure Atlas search indexes at startup (ensure mongot/Atlas Local is ready)",
		);
	}
}
