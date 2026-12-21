import type {
	AskStreamEvent,
	CreateRepoRequest,
	CreateRepoResponse,
	DeleteRepoResponse,
	JobResponse,
	ListReposResponse,
	RepoFileResponse,
	SyncRepoResponse,
} from "@codecompass/shared";

const API_BASE =
	(import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "/api/v1";

interface ApiErrorBody {
	error?: {
		code?: string;
		message?: string;
	};
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
	const res = await fetch(url, {
		...init,
		headers: {
			"Content-Type": "application/json",
			...(init?.headers ?? {}),
		},
	});

	if (!res.ok) {
		let message = `Request failed (${res.status})`;
		try {
			const body = (await res.json()) as ApiErrorBody;
			if (body.error?.message) {
				message = body.error.message;
			}
		} catch {
			// Keep default message
		}
		throw new Error(message);
	}

	return (await res.json()) as T;
}

export async function fetchHealth(): Promise<{ status: string }> {
	const res = await fetch(`${API_BASE}/health`);
	return (await res.json()) as { status: string };
}

export function fetchRepos(): Promise<ListReposResponse> {
	return requestJson<ListReposResponse>(`${API_BASE}/repos`);
}

export function createRepo(
	body: CreateRepoRequest,
): Promise<CreateRepoResponse> {
	return requestJson<CreateRepoResponse>(`${API_BASE}/repos`, {
		method: "POST",
		body: JSON.stringify(body),
	});
}

export function fetchJob(jobId: string): Promise<JobResponse> {
	return requestJson<JobResponse>(`${API_BASE}/jobs/${jobId}`);
}

export function syncRepo(repoId: string): Promise<SyncRepoResponse> {
	return requestJson<SyncRepoResponse>(`${API_BASE}/repos/${repoId}/sync`, {
		method: "POST",
	});
}

export function deleteRepo(repoId: string): Promise<DeleteRepoResponse> {
	return requestJson<DeleteRepoResponse>(`${API_BASE}/repos/${repoId}`, {
		method: "DELETE",
	});
}

export function fetchRepoFile(
	repoId: string,
	filePath: string,
	startLine?: number,
	endLine?: number,
): Promise<RepoFileResponse> {
	const params = new URLSearchParams({ path: filePath });
	if (startLine) {
		params.set("startLine", String(startLine));
	}
	if (endLine) {
		params.set("endLine", String(endLine));
	}
	return requestJson<RepoFileResponse>(
		`${API_BASE}/repos/${repoId}/file?${params.toString()}`,
	);
}

export async function streamAskQuestion(
	repoId: string,
	question: string,
	onEvent: (event: AskStreamEvent) => void,
	signal?: AbortSignal,
): Promise<void> {
	const res = await fetch(`${API_BASE}/ask`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "text/event-stream",
		},
		body: JSON.stringify({ repoId, question, stream: true }),
		signal,
	});

	if (!res.ok) {
		let message = `Request failed (${res.status})`;
		try {
			const body = (await res.json()) as ApiErrorBody;
			if (body.error?.message) {
				message = body.error.message;
			}
		} catch {
			// Keep default message
		}
		throw new Error(message);
	}

	const reader = res.body?.getReader();
	if (!reader) {
		throw new Error("Streaming response body is empty");
	}

	const decoder = new TextDecoder();
	let buffer = "";

	while (true) {
		const { done, value } = await reader.read();
		if (done) {
			break;
		}
		buffer += decoder.decode(value, { stream: true });

		const blocks = buffer.split("\n\n");
		buffer = blocks.pop() ?? "";

		for (const block of blocks) {
			const lines = block.split("\n");
			const dataLine = lines.find((line) => line.startsWith("data:"));
			if (!dataLine) {
				continue;
			}
			const jsonText = dataLine.slice("data:".length).trim();
			if (!jsonText) {
				continue;
			}
			try {
				const parsed = JSON.parse(jsonText) as AskStreamEvent;
				onEvent(parsed);
			} catch {
				// Ignore malformed SSE chunk
			}
		}
	}
}
