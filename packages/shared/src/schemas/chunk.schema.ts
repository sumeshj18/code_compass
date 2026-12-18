import { z } from "zod";
import { CHUNK_KINDS } from "../constants/repo.constants.js";

export const chunkKindSchema = z.enum(CHUNK_KINDS);
export type ChunkKind = z.infer<typeof chunkKindSchema>;

export const chunkMetadataSchema = z.object({
	repoId: z.string().min(1),
	file: z.string().min(1),
	module: z.string(),
	symbol: z.string(),
	kind: chunkKindSchema,
	parent: z.string().optional(),
	startLine: z.number().int().positive(),
	endLine: z.number().int().positive(),
	commitSha: z.string().min(1),
	imports: z.array(z.string()),
});
export type ChunkMetadata = z.infer<typeof chunkMetadataSchema>;

export const chunkSchema = chunkMetadataSchema.extend({
	id: z.string().optional(),
	content: z.string(),
	embeddingContent: z.string().optional(),
});
export type Chunk = z.infer<typeof chunkSchema>;

export const chunkFilterSchema = z.object({
	repoId: z.string().min(1).optional(),
	fileGlob: z.string().min(1).optional(),
	kind: chunkKindSchema.optional(),
	module: z.string().min(1).optional(),
});
export type ChunkFilter = z.infer<typeof chunkFilterSchema>;

export const scoredChunkSchema = chunkSchema.extend({
	score: z.number(),
});
export type ScoredChunk = z.infer<typeof scoredChunkSchema>;
