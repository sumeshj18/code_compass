export const CHUNK_KINDS = [
	"function",
	"class",
	"method",
	"interface",
	"type",
	"enum",
	"const",
	"markdown",
	"json",
] as const;

export const REPO_SOURCE_TYPES = ["url", "path"] as const;

export const REPO_STATUS = {
	PENDING: "pending",
	INDEXING: "indexing",
	READY: "ready",
	FAILED: "failed",
} as const;

export const REPO_STATUS_VALUES = [
	REPO_STATUS.PENDING,
	REPO_STATUS.INDEXING,
	REPO_STATUS.READY,
	REPO_STATUS.FAILED,
] as const;

export const JOB_STATUS = {
	QUEUED: "queued",
	RUNNING: "running",
	COMPLETED: "completed",
	FAILED: "failed",
} as const;

export const JOB_STATUS_VALUES = [
	JOB_STATUS.QUEUED,
	JOB_STATUS.RUNNING,
	JOB_STATUS.COMPLETED,
	JOB_STATUS.FAILED,
] as const;
