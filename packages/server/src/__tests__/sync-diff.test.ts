import { parseGitDiffNameStatus } from "@indexer/git.client.js";
import { describe, expect, it } from "vitest";

describe("parseGitDiffNameStatus", () => {
	it("categorizes added, modified, and deleted indexable files", () => {
		const raw = [
			"A\tsrc/new-feature.ts",
			"M\tsrc/existing.ts",
			"D\tsrc/removed.ts",
		].join("\n");

		const diff = parseGitDiffNameStatus(raw);
		expect(diff.added).toEqual(["src/new-feature.ts"]);
		expect(diff.updated).toEqual(["src/existing.ts"]);
		expect(diff.deleted).toEqual(["src/removed.ts"]);
	});

	it("treats renamed files as deleted old path and added new path", () => {
		const raw = "R100\tsrc/old-name.ts\tsrc/new-name.ts";

		const diff = parseGitDiffNameStatus(raw);
		expect(diff.deleted).toEqual(["src/old-name.ts"]);
		expect(diff.added).toEqual(["src/new-name.ts"]);
		expect(diff.updated).toEqual([]);
	});

	it("ignores non-indexable files", () => {
		const raw = [
			"A\tassets/logo.png",
			"M\t.env.local",
			"A\tREADME.md",
			"M\tpackage.json",
		].join("\n");

		const diff = parseGitDiffNameStatus(raw);
		expect(diff.added).toEqual(["README.md"]);
		expect(diff.updated).toEqual(["package.json"]);
		expect(diff.deleted).toEqual([]);
	});
});
