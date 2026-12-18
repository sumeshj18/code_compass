import type { ChunkKind } from "@codecompass/shared";
import { getDatabase } from "@config/database.js";
import { COLLECTIONS } from "@constants/db.constants.js";
import type { Collection, ObjectId } from "mongodb";

export interface SymbolDocument {
	_id?: ObjectId;
	repoId: string;
	name: string;
	kind: ChunkKind;
	file: string;
	module: string;
	parent?: string;
	startLine: number;
	endLine: number;
	signature: string;
	jsDoc?: string;
}

export function symbolsCollection(): Collection<SymbolDocument> {
	return getDatabase().collection<SymbolDocument>(COLLECTIONS.SYMBOLS);
}
