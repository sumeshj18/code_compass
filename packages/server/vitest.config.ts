import path from "node:path";
import { defineConfig } from "vitest/config";

const srcDir = path.resolve(import.meta.dirname, "src");

export default defineConfig({
	resolve: {
		alias: {
			"@src": srcDir,
			"@config": path.join(srcDir, "config"),
			"@constants": path.join(srcDir, "constants"),
			"@controllers": path.join(srcDir, "controllers"),
			"@middlewares": path.join(srcDir, "middlewares"),
			"@repositories": path.join(srcDir, "repositories"),
			"@routes": path.join(srcDir, "routes"),
			"@models": path.join(srcDir, "models"),
			"@chunker": path.join(srcDir, "chunker"),
			"@indexer": path.join(srcDir, "indexer"),
			"@retrieval": path.join(srcDir, "retrieval"),
			"@tools": path.join(srcDir, "tools"),
			"@agent": path.join(srcDir, "agent"),
			"@utils": path.join(srcDir, "utils"),
		},
	},
	test: {
		environment: "node",
		setupFiles: ["./vitest.setup.ts"],
		include: ["src/**/*.test.ts"],
	},
});
