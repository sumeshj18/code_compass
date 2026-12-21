import type { Citation } from "@codecompass/shared";
import { AlertCircle, FileCode2, Loader2 } from "lucide-react";
import { Highlight, themes } from "prism-react-renderer";
import { useEffect, useRef } from "react";
import { useRepoFile } from "../hooks/useRepoFile";

interface CodeViewerPanelProps {
	repoId: string;
	citation: Citation | null;
}

function detectLanguage(file: string): string {
	const lower = file.toLowerCase();
	if (lower.endsWith(".tsx")) return "tsx";
	if (lower.endsWith(".ts")) return "typescript";
	if (lower.endsWith(".jsx")) return "jsx";
	if (lower.endsWith(".js")) return "javascript";
	if (lower.endsWith(".json")) return "json";
	if (lower.endsWith(".md")) return "markdown";
	return "typescript";
}

export function CodeViewerPanel({ repoId, citation }: CodeViewerPanelProps) {
	const highlightRef = useRef<HTMLDivElement | null>(null);
	const { data, isLoading, isError, error } = useRepoFile(repoId, citation);

	useEffect(() => {
		highlightRef.current?.scrollIntoView({
			block: "center",
			behavior: "smooth",
		});
	}, [data, citation?.startLine]);

	if (!citation) {
		return (
			<div className="state-box">
				<FileCode2 size={20} />
				<p>Click any citation in the chat to inspect the source lines here.</p>
			</div>
		);
	}

	if (isLoading) {
		return (
			<div className="state-box">
				<Loader2 size={20} className="spin" />
				<p>Loading {citation.file}…</p>
			</div>
		);
	}

	if (isError || !data) {
		return (
			<div className="state-box">
				<AlertCircle size={20} />
				<p>
					{error instanceof Error
						? error.message
						: `Could not load ${citation.file}`}
				</p>
			</div>
		);
	}

	const language = detectLanguage(data.file);

	return (
		<div>
			<div className="code-viewer-header">
				<span>{data.file}</span>
				<span>
					L{citation.startLine}-L{citation.endLine}
				</span>
			</div>

			<Highlight theme={themes.nightOwl} code={data.content} language={language}>
				{({ style, tokens, getLineProps, getTokenProps }) => (
					<pre className="code-pre" style={style}>
						{tokens.map((line, i) => {
							const lineNum = i + 1;
							const isHighlighted =
								lineNum >= citation.startLine && lineNum <= citation.endLine;
							const isFirstHighlight = lineNum === citation.startLine;

							return (
								<div
									key={lineNum}
									ref={isFirstHighlight ? highlightRef : undefined}
									{...getLineProps({ line })}
									className={`code-line${isHighlighted ? " highlighted" : ""}`}
								>
									<span className="line-num">{lineNum}</span>
									<span>
										{line.map((token, key) => (
											<span key={key} {...getTokenProps({ token })} />
										))}
									</span>
								</div>
							);
						})}
					</pre>
				)}
			</Highlight>
		</div>
	);
}
