import { useQuery } from "@tanstack/react-query";
import { fetchHealth } from "../api/client";

export function useHealth() {
	const query = useQuery({
		queryKey: ["health"],
		queryFn: fetchHealth,
		refetchInterval: 30_000,
	});

	return {
		...query,
		isHealthy: query.data?.status === "ok",
	};
}
