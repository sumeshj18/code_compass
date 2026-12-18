export const COLLECTIONS = {
	REPOS: "repos",
	JOBS: "jobs",
	CHUNKS: "chunks",
	SYMBOLS: "symbols",
	REFERENCES: "references",
} as const;

export const SEARCH_INDEXES = {
	CHUNKS_VECTOR: "chunks_vector_index",
	CHUNKS_TEXT: "chunks_text_index",
} as const;

export const JOB_TYPES = {
	INDEX: "index",
	SYNC: "sync",
} as const;

export type JobType = (typeof JOB_TYPES)[keyof typeof JOB_TYPES];
