import { type Db, MongoClient, type MongoClientOptions } from "mongodb";
import { config } from "./env.js";
import { logger } from "./logger.js";

let client: MongoClient | null = null;
let db: Db | null = null;
let connectPromise: Promise<Db> | null = null;

/**
 * Connect to MongoDB (including Atlas Local) using `config.database.url`,
 * verify connectivity with a `ping` command, and reuse the singleton `Db`.
 */
export async function connectDatabase(
	options?: MongoClientOptions,
): Promise<Db> {
	if (db) {
		return db;
	}

	if (connectPromise) {
		return connectPromise;
	}

	connectPromise = (async () => {
		const mongoClient = new MongoClient(config.database.url, {
			serverSelectionTimeoutMS: config.database.serverSelectionTimeoutMs,
			...options,
		});

		try {
			await mongoClient.connect();
			const database = mongoClient.db();
			await database.command({ ping: 1 });

			client = mongoClient;
			db = database;

			logger.info({ database: database.databaseName }, "Connected to MongoDB");

			return database;
		} catch (err) {
			await mongoClient.close().catch(() => {});
			client = null;
			db = null;
			logger.error({ err }, "Failed to connect to MongoDB");
			throw err;
		} finally {
			connectPromise = null;
		}
	})();

	return connectPromise;
}

/**
 * Return the active `Db` instance. Throws if `connectDatabase()` has not succeeded.
 */
export function getDatabase(): Db {
	if (!db) {
		throw new Error(
			"Database has not been initialized. Call connectDatabase() first.",
		);
	}

	return db;
}

/**
 * Return the active `MongoClient` instance. Throws if `connectDatabase()` has not succeeded.
 */
export function getMongoClient(): MongoClient {
	if (!client) {
		throw new Error(
			"MongoClient has not been initialized. Call connectDatabase() first.",
		);
	}

	return client;
}

/**
 * Check MongoDB connectivity for health checks without throwing.
 */
export async function pingDatabase(): Promise<boolean> {
	if (!db) {
		return false;
	}

	try {
		await db.command({ ping: 1 });
		return true;
	} catch (err) {
		logger.warn({ err }, "MongoDB health check ping failed");
		return false;
	}
}

/**
 * Gracefully close the MongoDB client connection and clear cached references.
 */
export async function disconnectDatabase(): Promise<void> {
	connectPromise = null;

	if (!client) {
		db = null;
		return;
	}

	const activeClient = client;
	client = null;
	db = null;

	await activeClient.close();
	logger.info("Disconnected from MongoDB");
}
