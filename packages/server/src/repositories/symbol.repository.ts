import {
	type SymbolDocument,
	symbolsCollection,
} from "@models/symbol.model.js";
import type { ClientSession } from "mongodb";

export const symbolRepository = {
	async insertMany(symbols: SymbolDocument[]): Promise<void> {
		if (symbols.length === 0) {
			return;
		}
		await symbolsCollection().insertMany(symbols);
	},

	async findByName(repoId: string, name: string): Promise<SymbolDocument[]> {
		return symbolsCollection().find({ repoId, name }).limit(20).toArray();
	},

	async deleteByRepo(
		repoId: string,
		options?: { session?: ClientSession },
	): Promise<void> {
		await symbolsCollection().deleteMany(
			{ repoId },
			options?.session ? { session: options.session } : undefined,
		);
	},

	async deleteByFile(repoId: string, file: string): Promise<void> {
		await symbolsCollection().deleteMany({ repoId, file });
	},
};
