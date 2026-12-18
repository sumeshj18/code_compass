import type {
	RepoSourceType,
	RepoStatus,
	RepoSummary,
} from "@codecompass/shared";
import { type RepoDocument, reposCollection } from "@models/repo.model.js";
import { type ClientSession, ObjectId } from "mongodb";

export interface CreateRepoInput {
	name: string;
	sourceType: RepoSourceType;
	source: string;
	status: RepoStatus;
}

export interface UpdateRepoInput {
	name?: string;
	localPath?: string;
	commitSha?: string;
	status?: RepoStatus;
	fileCount?: number;
	chunkCount?: number;
	lastIndexedAt?: Date;
}

export function toRepoSummary(doc: RepoDocument): RepoSummary {
	return {
		id: doc._id ? doc._id.toHexString() : "",
		name: doc.name,
		sourceType: doc.sourceType,
		source: doc.source,
		status: doc.status,
		createdAt: doc.createdAt.toISOString(),
		updatedAt: doc.updatedAt.toISOString(),
		...(doc.commitSha !== undefined ? { commitSha: doc.commitSha } : {}),
		...(doc.fileCount !== undefined ? { fileCount: doc.fileCount } : {}),
		...(doc.chunkCount !== undefined ? { chunkCount: doc.chunkCount } : {}),
		...(doc.lastIndexedAt !== undefined
			? { lastIndexedAt: doc.lastIndexedAt.toISOString() }
			: {}),
	};
}

export const repoRepository = {
	async create(
		input: CreateRepoInput,
		options?: { session?: ClientSession },
	): Promise<RepoDocument> {
		const now = new Date();
		const doc: RepoDocument = {
			name: input.name,
			sourceType: input.sourceType,
			source: input.source,
			status: input.status,
			createdAt: now,
			updatedAt: now,
		};

		const result = await reposCollection().insertOne(
			doc,
			options?.session ? { session: options.session } : undefined,
		);
		return { ...doc, _id: result.insertedId };
	},

	async findById(id: string): Promise<RepoDocument | null> {
		if (!ObjectId.isValid(id)) {
			return null;
		}
		return reposCollection().findOne({ _id: new ObjectId(id) });
	},

	async findBySource(source: string): Promise<RepoDocument | null> {
		return reposCollection().findOne({ source });
	},

	async listAll(): Promise<RepoDocument[]> {
		return reposCollection().find().sort({ createdAt: -1 }).toArray();
	},

	async update(
		id: string,
		patch: UpdateRepoInput,
		options?: { session?: ClientSession },
	): Promise<void> {
		if (!ObjectId.isValid(id)) {
			return;
		}
		await reposCollection().updateOne(
			{ _id: new ObjectId(id) },
			{
				$set: {
					...patch,
					updatedAt: new Date(),
				},
			},
			options?.session ? { session: options.session } : undefined,
		);
	},

	async deleteById(
		id: string,
		options?: { session?: ClientSession },
	): Promise<boolean> {
		if (!ObjectId.isValid(id)) {
			return false;
		}
		const result = await reposCollection().deleteOne(
			{ _id: new ObjectId(id) },
			options?.session ? { session: options.session } : undefined,
		);
		return result.deletedCount > 0;
	},
};
