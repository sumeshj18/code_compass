import {
	type ReferenceDocument,
	referencesCollection,
} from "@models/reference.model.js";
import type { ClientSession } from "mongodb";

export const referenceRepository = {
	async insertMany(references: ReferenceDocument[]): Promise<void> {
		if (references.length === 0) {
			return;
		}
		await referencesCollection().insertMany(references);
	},

	async deleteByRepo(
		repoId: string,
		options?: { session?: ClientSession },
	): Promise<void> {
		await referencesCollection().deleteMany(
			{ repoId },
			options?.session ? { session: options.session } : undefined,
		);
	},

	async deleteByFile(repoId: string, file: string): Promise<void> {
		await referencesCollection().deleteMany({ repoId, file });
	},
};
