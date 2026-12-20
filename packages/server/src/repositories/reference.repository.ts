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

	async findBySymbol(
		repoId: string,
		symbol: string,
	): Promise<ReferenceDocument[]> {
		return referencesCollection().find({ repoId, symbol }).limit(50).toArray();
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
