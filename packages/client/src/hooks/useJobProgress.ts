import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchJob } from "../api/client";

export function useJobProgress(jobId: string, onComplete: () => void) {
	const query = useQuery({
		queryKey: ["job", jobId],
		queryFn: () => fetchJob(jobId),
		refetchInterval: (q) => {
			const status = q.state.data?.status;
			return status === "completed" || status === "failed" ? false : 1500;
		},
	});

	const status = query.data?.status;

	useEffect(() => {
		if (status === "completed" || status === "failed") {
			onComplete();
		}
	}, [status, onComplete]);

	const total = Math.max(query.data?.progress.totalFiles ?? 1, 1);
	const processed = query.data?.progress.processedFiles ?? 0;
	const percent = Math.min(100, Math.round((processed / total) * 100));

	return {
		job: query.data,
		percent,
	};
}
