import type { ToolCallTrace } from "@codecompass/shared";
import { Loader2, Wrench } from "lucide-react";

interface ToolTracePanelProps {
	traces: ToolCallTrace[];
	activeTool?: string | null;
}

export function ToolTracePanel({ traces, activeTool }: ToolTracePanelProps) {
	if (traces.length === 0 && !activeTool) {
		return (
			<div className="state-box">
				<Wrench size={20} />
				<p>Tool calls for the current answer will appear here.</p>
			</div>
		);
	}

	return (
		<div>
			{traces.map((trace, idx) => (
				<div key={`${trace.tool}-${idx}`} className="trace-item">
					<div className="trace-header">
						<span className="trace-tool">{trace.tool}</span>
						<span className="trace-duration">
							{trace.durationMs.toFixed(0)} ms
						</span>
					</div>
					<pre className="trace-input">
						{JSON.stringify(trace.input, null, 2)}
					</pre>
					<div className="trace-summary">{trace.resultSummary}</div>
				</div>
			))}

			{activeTool && (
				<div className="trace-item">
					<div className="trace-header">
						<span className="trace-tool">{activeTool}</span>
						<Loader2 size={14} className="spin" />
					</div>
					<div className="trace-summary">Running tool…</div>
				</div>
			)}
		</div>
	);
}
