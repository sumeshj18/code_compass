import { TOOL_NAMES } from "@codecompass/shared";
import { referenceRepository } from "@repositories/reference.repository.js";
import { z } from "zod";
import type {
	Tool,
	ToolContext,
	ToolExecutionResult,
} from "./tool.interface.js";

const findReferencesInputSchema = z.object({
	symbol: z.string().min(1).describe("Exact symbol name whose usages to find"),
});

export type FindReferencesInput = z.infer<typeof findReferencesInputSchema>;

export function createFindReferencesTool(): Tool<FindReferencesInput> {
	return {
		name: TOOL_NAMES.FIND_REFERENCES,
		description:
			"Find usages/references of a symbol across the repository from the reference index.",
		schema: findReferencesInputSchema,
		async execute(
			input: FindReferencesInput,
			ctx: ToolContext,
		): Promise<ToolExecutionResult> {
			const refs = await referenceRepository.findBySymbol(
				ctx.repoId,
				input.symbol,
			);

			if (refs.length === 0) {
				return {
					output: `No references found for "${input.symbol}".`,
					summary: `0 references for ${input.symbol}`,
					retrievedRanges: [],
				};
			}

			const retrievedRanges = refs.map((ref) => ({
				file: ref.file,
				startLine: ref.line,
				endLine: ref.line,
			}));

			const output = refs
				.map(
					(ref) =>
						`[${ref.file}:L${ref.line}-L${ref.line}] col ${ref.column}: ${ref.snippet}`,
				)
				.join("\n");

			return {
				output,
				summary: `Found ${refs.length} reference(s) for ${input.symbol}`,
				retrievedRanges,
			};
		},
	};
}
