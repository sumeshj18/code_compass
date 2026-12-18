import type { JobProgress, JobStatus } from "@codecompass/shared";
import { getDatabase } from "@config/database.js";
import { COLLECTIONS, type JobType } from "@constants/db.constants.js";
import type { Collection, ObjectId } from "mongodb";

export interface JobDocument {
	_id?: ObjectId;
	repoId: string;
	type: JobType;
	status: JobStatus;
	progress: JobProgress;
	error?: string;
	createdAt: Date;
	updatedAt: Date;
}

export function jobsCollection(): Collection<JobDocument> {
	return getDatabase().collection<JobDocument>(COLLECTIONS.JOBS);
}
