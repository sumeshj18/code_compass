export const TOOL_NAMES = {
	SEARCH_CODE: "search_code",
	GET_SYMBOL: "get_symbol",
	FIND_REFERENCES: "find_references",
	READ_FILE: "read_file",
	GIT_HISTORY: "git_history",
} as const;

export const TOOL_NAME_VALUES = [
	TOOL_NAMES.SEARCH_CODE,
	TOOL_NAMES.GET_SYMBOL,
	TOOL_NAMES.FIND_REFERENCES,
	TOOL_NAMES.READ_FILE,
	TOOL_NAMES.GIT_HISTORY,
] as const;
