import type { RepoSourceType, RepoStatus } from "@codecompass/shared";
import { getDatabase } from "@config/database.js";
import { COLLECTIONS } from "@constants/db.constants.js";
import type { Collection, ObjectId } from "mongodb";

export interface RepoDocument {
	_id?: ObjectId;
	name: string;
	sourceType: RepoSourceType;
	source: string;
	localPath?: string;
	commitSha?: string;
	status: RepoStatus;
	fileCount?: number;
	chunkCount?: number;
	lastIndexedAt?: Date;
	createdAt: Date;
	updatedAt: Date;
}

export function reposCollection(): Collection<RepoDocument> {
	return getDatabase().collection<RepoDocument>(COLLECTIONS.REPOS);
}
