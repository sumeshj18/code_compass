import type { Citation } from "@codecompass/shared";
import { useQuery } from "@tanstack/react-query";
import { fetchRepoFile } from "../api/client";

export function useRepoFile(repoId: string, citation: Citation | null) {
	return useQuery({
		queryKey: [
			"repo-file",
			repoId,
			citation?.file,
			citation?.startLine,
			citation?.endLine,
		],
		queryFn: () =>
			fetchRepoFile(
				repoId,
				citation?.file ?? "",
				citation?.startLine,
				citation?.endLine,
			),
		enabled: Boolean(citation),
	});
}
