import { mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { isNonCodeFile } from "@chunker/markdown.chunker.js";
import { isCodeFile } from "@chunker/ts-morph.chunker.js";
import type { RepoSourceType } from "@codecompass/shared";
import { config } from "@config/env.js";
import { AppError } from "@utils/app-error.js";
import { simpleGit } from "simple-git";

export interface PreparedRepository {
	localPath: string;
	commitSha: string;
	name: string;
}

export function deriveRepoName(
	sourceType: RepoSourceType,
	source: string,
): string {
	if (sourceType === "path") {
		return path.basename(path.resolve(source));
	}

	const cleaned = source.replace(/\/+$/, "").replace(/\.git$/, "");
	const parts = cleaned.split(/[/:]/).filter(Boolean);
	return parts.at(-1) ?? "repository";
}

export function normalizeRepoSource(
	sourceType: RepoSourceType,
	source: string,
): string {
	if (sourceType === "path") {
		return path.resolve(source);
	}
	return source.trim().replace(/\/+$/, "");
}

function validateGitUrl(url: string): void {
	const isSsh = /^git@[a-zA-Z0-9.-]+:/.test(url);
	if (isSsh) {
		return;
	}

	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
			throw new Error("Unsupported protocol");
		}
	} catch {
		throw AppError.badRequest(
			"Invalid Git repository URL. Use https://, http://, or git@host:owner/repo.git",
		);
	}
}

function assertWithinAllowedRoot(resolvedPath: string): void {
	const allowedRoot = config.indexer.allowedLocalRepoRoot;
	if (!allowedRoot) {
		return;
	}
	const resolvedRoot = path.resolve(allowedRoot);
	if (
		resolvedPath !== resolvedRoot &&
		!resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)
	) {
		throw AppError.badRequest(
			"Local repository path is outside ALLOWED_LOCAL_REPO_ROOT",
		);
	}
}

export async function prepareRepository(
	sourceType: RepoSourceType,
	source: string,
	repoId: string,
): Promise<PreparedRepository> {
	if (sourceType === "url") {
		validateGitUrl(source);
		const baseDir = path.resolve(config.indexer.reposBaseDir);
		const targetDir = path.join(baseDir, repoId);

		await mkdir(baseDir, { recursive: true });
		await rm(targetDir, { recursive: true, force: true });

		await simpleGit().clone(source, targetDir);
		const commitSha = (await simpleGit(targetDir).revparse(["HEAD"])).trim();

		return {
			localPath: targetDir,
			commitSha,
			name: deriveRepoName(sourceType, source),
		};
	}

	const resolvedPath = path.resolve(source);
	assertWithinAllowedRoot(resolvedPath);

	let dirStat: Awaited<ReturnType<typeof stat>>;
	try {
		dirStat = await stat(resolvedPath);
	} catch {
		throw AppError.badRequest(`Local path does not exist: ${resolvedPath}`);
	}

	if (!dirStat.isDirectory()) {
		throw AppError.badRequest(`Local path is not a directory: ${resolvedPath}`);
	}

	const git = simpleGit(resolvedPath);
	const isRepo = await git.checkIsRepo();
	if (!isRepo) {
		throw AppError.badRequest(
			`Local path is not a Git repository: ${resolvedPath}`,
		);
	}

	const commitSha = (await git.revparse(["HEAD"])).trim();
	return {
		localPath: resolvedPath,
		commitSha,
		name: deriveRepoName(sourceType, resolvedPath),
	};
}

export interface GitDiffFiles {
	added: string[];
	updated: string[];
	deleted: string[];
}

export function isIndexableFile(file: string): boolean {
	return isCodeFile(file) || isNonCodeFile(file);
}

/**
 * Parse `git diff --name-status <fromSha> <toSha>` output into added, updated,
 * and deleted indexable file lists (renames remove the old path and add the new path).
 */
export function parseGitDiffNameStatus(rawOutput: string): GitDiffFiles {
	const added = new Set<string>();
	const updated = new Set<string>();
	const deleted = new Set<string>();

	const normalize = (file: string) => file.trim().replaceAll("\\", "/");

	for (const line of rawOutput.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed) {
			continue;
		}

		const parts = trimmed.split("\t");
		const status = parts[0]?.trim() ?? "";

		if (status.startsWith("R") && parts.length >= 3) {
			const oldFile = normalize(parts[1] ?? "");
			const newFile = normalize(parts[2] ?? "");
			if (oldFile && isIndexableFile(oldFile)) {
				deleted.add(oldFile);
			}
			if (newFile && isIndexableFile(newFile)) {
				added.add(newFile);
			}
			continue;
		}

		if (status.startsWith("C") && parts.length >= 3) {
			const newFile = normalize(parts[2] ?? "");
			if (newFile && isIndexableFile(newFile)) {
				added.add(newFile);
			}
			continue;
		}

		const file = normalize(parts[1] ?? "");
		if (!file || !isIndexableFile(file)) {
			continue;
		}

		if (status === "A") {
			added.add(file);
		} else if (status === "D") {
			deleted.add(file);
		} else if (status === "M" || status === "T") {
			updated.add(file);
		}
	}

	// Ensure a file listed in both deleted and added/updated (e.g. delete+recreate) isn't duplicated in deleted
	for (const file of added) {
		deleted.delete(file);
		updated.delete(file);
	}
	for (const file of updated) {
		deleted.delete(file);
	}

	return {
		added: [...added],
		updated: [...updated],
		deleted: [...deleted],
	};
}

export async function pullAndGetHead(
	sourceType: RepoSourceType,
	localPath: string,
): Promise<string> {
	const git = simpleGit(localPath);
	if (sourceType === "url") {
		await git.pull();
	}
	return (await git.revparse(["HEAD"])).trim();
}

export async function getChangedFiles(
	localPath: string,
	fromCommitSha: string,
	toCommitSha: string,
): Promise<GitDiffFiles> {
	const raw = await simpleGit(localPath).raw([
		"diff",
		"--name-status",
		fromCommitSha,
		toCommitSha,
	]);
	return parseGitDiffNameStatus(raw);
}

export async function listIndexableFiles(localPath: string): Promise<string[]> {
	const raw = await simpleGit(localPath).raw(["ls-files"]);
	const files = raw
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);

	return files.filter(isIndexableFile);
}

export async function removeClonedRepository(
	sourceType: RepoSourceType,
	localPath?: string,
): Promise<void> {
	if (sourceType !== "url" || !localPath) {
		return;
	}

	const baseDir = path.resolve(config.indexer.reposBaseDir);
	const resolvedTarget = path.resolve(localPath);
	if (!resolvedTarget.startsWith(`${baseDir}${path.sep}`)) {
		return;
	}

	await rm(resolvedTarget, { recursive: true, force: true });
}
