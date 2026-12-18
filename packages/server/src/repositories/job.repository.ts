import {
	JOB_STATUS,
	type JobProgress,
	type JobResponse,
	type JobStatus,
} from "@codecompass/shared";
import type { JobType } from "@constants/db.constants.js";
import { type JobDocument, jobsCollection } from "@models/job.model.js";
import { type ClientSession, ObjectId } from "mongodb";

export interface CreateJobInput {
	repoId: string;
	type: JobType;
	status?: JobStatus;
	progress?: JobProgress;
}

export function toJobResponse(doc: JobDocument): JobResponse {
	return {
		id: doc._id ? doc._id.toHexString() : "",
		repoId: doc.repoId,
		status: doc.status,
		progress: doc.progress,
		createdAt: doc.createdAt.toISOString(),
		updatedAt: doc.updatedAt.toISOString(),
		...(doc.error !== undefined ? { error: doc.error } : {}),
	};
}

export const jobRepository = {
	async create(
		input: CreateJobInput,
		options?: { session?: ClientSession },
	): Promise<JobDocument> {
		const now = new Date();
		const doc: JobDocument = {
			repoId: input.repoId,
			type: input.type,
			status: input.status ?? JOB_STATUS.QUEUED,
			progress: input.progress ?? {
				processedFiles: 0,
				totalFiles: 0,
				chunksCreated: 0,
			},
			createdAt: now,
			updatedAt: now,
		};

		const result = await jobsCollection().insertOne(
			doc,
			options?.session ? { session: options.session } : undefined,
		);
		return { ...doc, _id: result.insertedId };
	},

	async findById(id: string): Promise<JobDocument | null> {
		if (!ObjectId.isValid(id)) {
			return null;
		}
		return jobsCollection().findOne({ _id: new ObjectId(id) });
	},

	async updateProgress(
		id: string,
		progress: Partial<JobProgress>,
	): Promise<void> {
		if (!ObjectId.isValid(id)) {
			return;
		}
		const setFields: Record<string, unknown> = { updatedAt: new Date() };
		if (progress.processedFiles !== undefined) {
			setFields["progress.processedFiles"] = progress.processedFiles;
		}
		if (progress.totalFiles !== undefined) {
			setFields["progress.totalFiles"] = progress.totalFiles;
		}
		if (progress.chunksCreated !== undefined) {
			setFields["progress.chunksCreated"] = progress.chunksCreated;
		}

		await jobsCollection().updateOne(
			{ _id: new ObjectId(id) },
			{ $set: setFields },
		);
	},

	async markRunning(
		id: string,
		options?: { session?: ClientSession },
	): Promise<void> {
		if (!ObjectId.isValid(id)) {
			return;
		}
		await jobsCollection().updateOne(
			{ _id: new ObjectId(id) },
			{
				$set: {
					status: JOB_STATUS.RUNNING,
					updatedAt: new Date(),
				},
			},
			options?.session ? { session: options.session } : undefined,
		);
	},

	async markCompleted(
		id: string,
		progress: JobProgress,
		options?: { session?: ClientSession },
	): Promise<void> {
		if (!ObjectId.isValid(id)) {
			return;
		}
		await jobsCollection().updateOne(
			{ _id: new ObjectId(id) },
			{
				$set: {
					status: JOB_STATUS.COMPLETED,
					progress,
					updatedAt: new Date(),
				},
			},
			options?.session ? { session: options.session } : undefined,
		);
	},

	async markFailed(id: string, errorMessage: string): Promise<void> {
		if (!ObjectId.isValid(id)) {
			return;
		}
		await jobsCollection().updateOne(
			{ _id: new ObjectId(id) },
			{
				$set: {
					status: JOB_STATUS.FAILED,
					error: errorMessage,
					updatedAt: new Date(),
				},
			},
		);
	},

	async deleteByRepo(
		repoId: string,
		options?: { session?: ClientSession },
	): Promise<void> {
		await jobsCollection().deleteMany(
			{ repoId },
			options?.session ? { session: options.session } : undefined,
		);
	},
};
