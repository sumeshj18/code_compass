export interface Route {
	method: "GET" | "POST";
	path: string;
	handlerName: string;
}

/**
 * Match an HTTP method and path against registered routes.
 */
export function matchRoute(
	routes: Route[],
	method: Route["method"],
	path: string,
): Route | undefined {
	return routes.find((r) => r.method === method && r.path === path);
}
