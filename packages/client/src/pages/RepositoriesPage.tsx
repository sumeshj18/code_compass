import {
	FolderGit2,
	Loader2,
	MessageSquare,
	Plus,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { useJobProgress } from "../hooks/useJobProgress";
import { useRepos } from "../hooks/useRepos";

function JobProgress({
	jobId,
	onComplete,
}: {
	jobId: string;
	onComplete: () => void;
}) {
	const { job, percent } = useJobProgress(jobId, onComplete);

	if (!job) {
		return (
			<div className="progress-wrap">
				<span className="repo-meta">
					<Loader2 size={12} className="spin" /> Starting indexing job…
				</span>
			</div>
		);
	}

	return (
		<div className="progress-wrap">
			<div className="progress-bar">
				<div className="progress-fill" style={{ width: `${percent}%` }} />
			</div>
			<div className="repo-meta">
				<span>Status: {job.status}</span>
				<span>
					{job.progress.processedFiles} / {job.progress.totalFiles} files
				</span>
				{job.progress.chunksCreated !== undefined && (
					<span>{job.progress.chunksCreated} chunks</span>
				)}
				{job.error && <span style={{ color: "#fca5a5" }}>{job.error}</span>}
			</div>
		</div>
	);
}

export function RepositoriesPage() {
	const [sourceType, setSourceType] = useState<"url" | "path">("url");
	const [sourceValue, setSourceValue] = useState("");
	const {
		repos,
		isLoading,
		isError,
		error,
		activeJobs,
		feedback,
		errorMsg,
		clearFeedback,
		markJobComplete,
		addMutation,
		syncMutation,
		deleteMutation,
	} = useRepos();

	function handleSubmit(e: FormEvent) {
		e.preventDefault();
		const trimmed = sourceValue.trim();
		if (!trimmed) {
			return;
		}
		clearFeedback();
		addMutation.mutate(
			sourceType === "url" ? { url: trimmed } : { path: trimmed },
			{ onSuccess: () => setSourceValue("") },
		);
	}

	return (
		<main className="page-container">
			<div className="page-header">
				<div>
					<h1 className="page-title">Repositories</h1>
					<p className="page-subtitle">
						Index a Git repository with AST chunking, then ask grounded
						questions with verified citations.
					</p>
				</div>
			</div>

			<form className="card add-repo-form" onSubmit={handleSubmit}>
				<div className="segmented" role="tablist" aria-label="Source type">
					<button
						type="button"
						className={sourceType === "url" ? "active" : ""}
						onClick={() => setSourceType("url")}
					>
						Git URL
					</button>
					<button
						type="button"
						className={sourceType === "path" ? "active" : ""}
						onClick={() => setSourceType("path")}
					>
						Local Path
					</button>
				</div>
				<input
					className="input"
					type="text"
					placeholder={
						sourceType === "url"
							? "https://github.com/owner/repo.git"
							: "/path/to/local/repository"
					}
					value={sourceValue}
					onChange={(e) => setSourceValue(e.target.value)}
				/>
				<button
					type="submit"
					className="btn btn-primary"
					disabled={addMutation.isPending || !sourceValue.trim()}
				>
					{addMutation.isPending ? (
						<Loader2 size={15} className="spin" />
					) : (
						<Plus size={15} />
					)}
					Add Repository
				</button>
			</form>

			{errorMsg && <div className="error-banner">{errorMsg}</div>}
			{feedback && (
				<div
					className="card"
					style={{ marginBottom: 16, padding: "10px 14px", fontSize: 13 }}
				>
					{feedback}
				</div>
			)}

			{isLoading ? (
				<div className="state-box">
					<Loader2 size={22} className="spin" />
					<p>Loading indexed repositories…</p>
				</div>
			) : isError ? (
				<div className="state-box">
					<p style={{ color: "#fca5a5" }}>
						{error instanceof Error
							? error.message
							: "Failed to load repositories"}
					</p>
				</div>
			) : repos.length === 0 ? (
				<div className="state-box">
					<FolderGit2 size={28} />
					<p>No repositories indexed yet. Add one above to get started.</p>
				</div>
			) : (
				<div className="repo-grid">
					{repos.map((repo) => {
						const jobId = activeJobs[repo.id];
						const isSyncing =
							syncMutation.isPending && syncMutation.variables === repo.id;
						const isDeleting =
							deleteMutation.isPending && deleteMutation.variables === repo.id;

						return (
							<div key={repo.id} className="repo-card">
								<div className="repo-card-top">
									<div>
										<div className="repo-name">
											<span>{repo.name}</span>
											<span className={`badge badge-${repo.status}`}>
												{repo.status}
											</span>
										</div>
										<div className="repo-source">{repo.source}</div>
									</div>

									<div className="repo-actions">
										{repo.status === "ready" && (
											<Link
												to={`/repos/${repo.id}/chat`}
												state={{ repoName: repo.name }}
												className="btn btn-primary"
											>
												<MessageSquare size={14} />
												Ask
											</Link>
										)}
										<button
											type="button"
											className="btn"
											disabled={isSyncing || repo.status !== "ready"}
											onClick={() => syncMutation.mutate(repo.id)}
										>
											<RefreshCw
												size={14}
												className={isSyncing ? "spin" : ""}
											/>
											Sync
										</button>
										<button
											type="button"
											className="btn btn-danger"
											disabled={isDeleting}
											onClick={() => deleteMutation.mutate(repo.id)}
										>
											{isDeleting ? (
												<Loader2 size={14} className="spin" />
											) : (
												<Trash2 size={14} />
											)}
											Delete
										</button>
									</div>
								</div>

								<div className="repo-meta">
									{repo.fileCount !== undefined && (
										<span>{repo.fileCount} files</span>
									)}
									{repo.chunkCount !== undefined && (
										<span>{repo.chunkCount} chunks</span>
									)}
									{repo.commitSha && (
										<span style={{ fontFamily: "var(--font-mono)" }}>
											{repo.commitSha.slice(0, 7)}
										</span>
									)}
								</div>

								{jobId && (
									<JobProgress
										jobId={jobId}
										onComplete={() => markJobComplete(repo.id)}
									/>
								)}
							</div>
						);
					})}
				</div>
			)}
		</main>
	);
}
