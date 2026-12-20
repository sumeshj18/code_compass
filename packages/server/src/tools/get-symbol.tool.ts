import { TOOL_NAMES } from "@codecompass/shared";
import { symbolRepository } from "@repositories/symbol.repository.js";
import { z } from "zod";
import type {
	Tool,
	ToolContext,
	ToolExecutionResult,
} from "./tool.interface.js";

const getSymbolInputSchema = z.object({
	name: z.string().min(1).describe("Exact symbol name to look up"),
});

export type GetSymbolInput = z.infer<typeof getSymbolInputSchema>;

export function createGetSymbolTool(): Tool<GetSymbolInput> {
	return {
		name: TOOL_NAMES.GET_SYMBOL,
		description:
			"Exact definition lookup for a symbol (function, class, method, interface, type, enum, const) from the symbol collection.",
		schema: getSymbolInputSchema,
		async execute(
			input: GetSymbolInput,
			ctx: ToolContext,
		): Promise<ToolExecutionResult> {
			const symbols = await symbolRepository.findByName(ctx.repoId, input.name);

			if (symbols.length === 0) {
				return {
					output: `No symbol definition found for "${input.name}".`,
					summary: `0 definitions for ${input.name}`,
					retrievedRanges: [],
				};
			}

			const retrievedRanges = symbols.map((sym) => ({
				file: sym.file,
				startLine: sym.startLine,
				endLine: sym.endLine,
			}));

			const output = symbols
				.map((sym) => {
					const header = `[${sym.file}:L${sym.startLine}-L${sym.endLine}] ${sym.kind} ${sym.name}${sym.parent ? ` (in ${sym.parent})` : ""}`;
					const doc = sym.jsDoc ? `\n${sym.jsDoc}` : "";
					return `${header}\n${sym.signature}${doc}`;
				})
				.join("\n\n");

			return {
				output,
				summary: `Found ${symbols.length} definition(s) for ${input.name}`,
				retrievedRanges,
			};
		},
	};
}
