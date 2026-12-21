import type { RepoSummary } from "@codecompass/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createRepo, deleteRepo, fetchRepos, syncRepo } from "../api/client";

export function useRepos() {
	const queryClient = useQueryClient();
	const [activeJobs, setActiveJobs] = useState<Record<string, string>>({});
	const [feedback, setFeedback] = useState<string | null>(null);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const reposQuery = useQuery({
		queryKey: ["repos"],
		queryFn: fetchRepos,
		refetchInterval: Object.keys(activeJobs).length > 0 ? 3000 : false,
	});

	const addMutation = useMutation({
		mutationFn: createRepo,
		onSuccess: (res) => {
			setErrorMsg(null);
			setActiveJobs((prev) => ({ ...prev, [res.repoId]: res.jobId }));
			void queryClient.invalidateQueries({ queryKey: ["repos"] });
		},
		onError: (err) => {
			setErrorMsg(err instanceof Error ? err.message : "Failed to add repo");
		},
	});

	const syncMutation = useMutation({
		mutationFn: syncRepo,
		onSuccess: (res) => {
			setErrorMsg(null);
			setFeedback(
				`Synced: +${res.added} added, ~${res.updated} updated, -${res.deleted} deleted, ${res.skipped} skipped.`,
			);
			void queryClient.invalidateQueries({ queryKey: ["repos"] });
		},
		onError: (err) => {
			setErrorMsg(err instanceof Error ? err.message : "Sync failed");
		},
	});

	const deleteMutation = useMutation({
		mutationFn: deleteRepo,
		onSuccess: () => {
			setErrorMsg(null);
			void queryClient.invalidateQueries({ queryKey: ["repos"] });
		},
		onError: (err) => {
			setErrorMsg(err instanceof Error ? err.message : "Delete failed");
		},
	});

	function clearFeedback() {
		setFeedback(null);
	}

	function markJobComplete(repoId: string) {
		setActiveJobs((prev) => {
			const next = { ...prev };
			delete next[repoId];
			return next;
		});
		void queryClient.invalidateQueries({ queryKey: ["repos"] });
	}

	const repos: RepoSummary[] = reposQuery.data?.repos ?? [];

	return {
		repos,
		isLoading: reposQuery.isLoading,
		isError: reposQuery.isError,
		error: reposQuery.error,
		activeJobs,
		feedback,
		errorMsg,
		clearFeedback,
		markJobComplete,
		addMutation,
		syncMutation,
		deleteMutation,
	};
}
