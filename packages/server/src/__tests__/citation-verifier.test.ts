import { verifyCitations } from "@agent/citation-verifier.js";
import { describe, expect, it } from "vitest";

describe("verifyCitations", () => {
	it("keeps citations covered by retrieved line ranges and marks them verified", () => {
		const result = verifyCitations(
			"Validation runs in validateEnv [src/config/validate-env.ts:L10-L25].",
			[
				{
					file: "src/config/validate-env.ts",
					startLine: 1,
					endLine: 50,
				},
			],
		);

		expect(result.answer).toContain("[src/config/validate-env.ts:L10-L25]");
		expect(result.citations).toEqual([
			{
				file: "src/config/validate-env.ts",
				startLine: 10,
				endLine: 25,
				verified: true,
			},
		]);
	});

	it("flags and strips citations outside retrieved line ranges", () => {
		const result = verifyCitations(
			"Auth is checked here [src/auth.ts:L90-L120] and verified here [src/auth.ts:L5-L15].",
			[{ file: "src/auth.ts", startLine: 1, endLine: 30 }],
		);

		expect(result.answer).not.toContain("[src/auth.ts:L90-L120]");
		expect(result.answer).toContain("[src/auth.ts:L5-L15]");
		expect(result.citations).toEqual([
			{ file: "src/auth.ts", startLine: 90, endLine: 120, verified: false },
			{ file: "src/auth.ts", startLine: 5, endLine: 15, verified: true },
		]);
	});

	it("supports single-line citations and normalizes leading ./ paths", () => {
		const result = verifyCitations("See [./src/app.ts:L12].", [
			{ file: "src/app.ts", startLine: 10, endLine: 20 },
		]);

		expect(result.citations).toEqual([
			{ file: "src/app.ts", startLine: 12, endLine: 12, verified: true },
		]);
	});
});
