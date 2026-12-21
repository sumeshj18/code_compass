import { readFile } from "node:fs/promises";
import path from "node:path";
import type { RepoFileQuery, RepoFileResponse } from "@codecompass/shared";
import { repoRepository } from "@repositories/repo.repository.js";
import { AppError } from "@utils/app-error.js";

export async function readIndexedRepoFile(
	repoId: string,
	query: RepoFileQuery,
): Promise<RepoFileResponse> {
	const repo = await repoRepository.findById(repoId);
	if (!repo?.localPath) {
		throw AppError.notFound(`Repository not found: ${repoId}`);
	}

	const repoRoot = path.resolve(repo.localPath);
	const normalizedRel = query.path.replaceAll("\\", "/").replace(/^\.\//, "");
	const absPath = path.resolve(repoRoot, normalizedRel);

	if (absPath !== repoRoot && !absPath.startsWith(`${repoRoot}${path.sep}`)) {
		throw AppError.badRequest("Invalid file path");
	}

	let raw: string;
	try {
		raw = await readFile(absPath, "utf8");
	} catch {
		throw AppError.notFound(`File not found: ${normalizedRel}`);
	}

	const lines = raw.split(/\r?\n/);
	const totalLines = lines.length;
	const startLine = Math.max(1, Math.min(query.startLine ?? 1, totalLines));
	const endLine = Math.max(
		startLine,
		Math.min(query.endLine ?? totalLines, totalLines),
	);

	return {
		repoId,
		file: normalizedRel,
		totalLines,
		startLine,
		endLine,
		content: raw,
	};
}
