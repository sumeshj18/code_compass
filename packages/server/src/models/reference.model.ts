import { getDatabase } from "@config/database.js";
import { COLLECTIONS } from "@constants/db.constants.js";
import type { Collection, ObjectId } from "mongodb";

export interface ReferenceDocument {
	_id?: ObjectId;
	repoId: string;
	symbol: string;
	file: string;
	line: number;
	column: number;
	targetFile?: string;
	snippet: string;
}

export function referencesCollection(): Collection<ReferenceDocument> {
	return getDatabase().collection<ReferenceDocument>(COLLECTIONS.REFERENCES);
}
