import type { Citation } from "@codecompass/shared";
import type { LineRange } from "@tools/tool.interface.js";

const CITATION_REGEX = /\[([^\]\s:]+):L(\d+)(?:-L?(\d+))?\]/g;

export interface VerifiedAnswerResult {
	answer: string;
	citations: Citation[];
}

function normalizePath(file: string): string {
	return file.trim().replaceAll("\\", "/").replace(/^\.\//, "");
}

function isRangeCovered(
	citedFile: string,
	startLine: number,
	endLine: number,
	seenRanges: LineRange[],
): boolean {
	const normalizedCited = normalizePath(citedFile);
	return seenRanges.some((seen) => {
		const normalizedSeen = normalizePath(seen.file);
		if (normalizedSeen !== normalizedCited) {
			return false;
		}
		return startLine >= seen.startLine && endLine <= seen.endLine;
	});
}

/**
 * Extract `[src/file.ts:L10-L48]` citations from an answer and verify each
 * against the exact file/line ranges the agent retrieved or read.
 * Unverified citations are flagged (`verified: false`) and stripped from inline prose.
 */
export function verifyCitations(
	answer: string,
	seenRanges: LineRange[],
): VerifiedAnswerResult {
	const seenKeys = new Set<string>();
	const citations: Citation[] = [];

	const sanitizedAnswer = answer.replace(
		CITATION_REGEX,
		(fullMatch, rawFile: string, rawStart: string, rawEnd?: string) => {
			const file = normalizePath(rawFile);
			const startLine = Number.parseInt(rawStart, 10);
			const endLine = rawEnd ? Number.parseInt(rawEnd, 10) : startLine;

			if (
				!Number.isFinite(startLine) ||
				!Number.isFinite(endLine) ||
				startLine <= 0 ||
				endLine < startLine
			) {
				return "";
			}

			const verified = isRangeCovered(file, startLine, endLine, seenRanges);
			const key = `${file}:${startLine}-${endLine}`;
			if (!seenKeys.has(key)) {
				seenKeys.add(key);
				citations.push({ file, startLine, endLine, verified });
			}

			return verified ? fullMatch : "";
		},
	);

	return {
		answer: sanitizedAnswer.replace(/[ \t]{2,}/g, " ").trim(),
		citations,
	};
}
