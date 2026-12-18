/**
 * Lightweight, deterministic token estimator (~4 chars/token).
 * Swap in `js-tiktoken` here if exact model-specific tokenization is needed.
 */
export function estimateTokens(text: string): number {
	if (text.length === 0) {
		return 0;
	}
	return Math.ceil(text.length / 4);
}
