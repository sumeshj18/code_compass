import type { Chunk } from "@codecompass/shared";
import { getDatabase } from "@config/database.js";
import { COLLECTIONS } from "@constants/db.constants.js";
import type { Collection, ObjectId } from "mongodb";

export interface ChunkDocument extends Omit<Chunk, "id"> {
	_id?: ObjectId;
	embedding: number[];
}

export function chunksCollection(): Collection<ChunkDocument> {
	return getDatabase().collection<ChunkDocument>(COLLECTIONS.CHUNKS);
}
