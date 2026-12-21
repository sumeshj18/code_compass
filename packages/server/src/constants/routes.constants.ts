export const API_ROUTES = {
	BASE: "/api/v1",
	HEALTH: "/health",
	REPOS: "/repos",
	JOBS: "/jobs",
	ASK: "/ask",
	ROOT: "/",
	BY_ID: "/:id",
	SYNC: "/:id/sync",
	FILE: "/:id/file",
} as const;
