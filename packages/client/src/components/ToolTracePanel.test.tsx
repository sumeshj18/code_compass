import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ToolTracePanel } from "./ToolTracePanel";

describe("ToolTracePanel", () => {
	it("shows empty state when no tools have run", () => {
		render(<ToolTracePanel traces={[]} />);
		expect(
			screen.getByText(/Tool calls for the current answer will appear here/i),
		).toBeInTheDocument();
	});

	it("renders tool call name, inputs, result summary, and duration", () => {
		render(
			<ToolTracePanel
				traces={[
					{
						tool: "search_code",
						input: { query: "validateEnv" },
						resultSummary: "Found 3 chunk(s)",
						durationMs: 142.4,
					},
				]}
			/>,
		);

		expect(screen.getByText("search_code")).toBeInTheDocument();
		expect(screen.getByText("142 ms")).toBeInTheDocument();
		expect(screen.getByText("Found 3 chunk(s)")).toBeInTheDocument();
		expect(screen.getByText(/"validateEnv"/)).toBeInTheDocument();
	});

	it("displays active tool indicator while running", () => {
		render(<ToolTracePanel traces={[]} activeTool="read_file" />);

		expect(screen.getByText("read_file")).toBeInTheDocument();
		expect(screen.getByText(/Running tool/i)).toBeInTheDocument();
	});
});
