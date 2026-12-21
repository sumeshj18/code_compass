import type { Citation } from "@codecompass/shared";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const CITATION_LINK_PREFIX = "#citation:";
const CITATION_GLOBAL_RE = /\[([^\]\s:]+):L(\d+)(?:-L?(\d+))?\]/g;

function linkifyCitations(text: string): string {
	return text.replace(
		CITATION_GLOBAL_RE,
		(fullMatch, file: string, start: string, end?: string) => {
			const encoded = encodeURIComponent(`${file}:${start}:${end ?? start}`);
			return `[${fullMatch.slice(1, -1)}](${CITATION_LINK_PREFIX}${encoded})`;
		},
	);
}

function parseCitationHref(href?: string): Citation | null {
	if (!href?.startsWith(CITATION_LINK_PREFIX)) {
		return null;
	}
	const decoded = decodeURIComponent(href.slice(CITATION_LINK_PREFIX.length));
	const parts = decoded.split(":");
	if (parts.length < 3) {
		return null;
	}
	const endStr = parts.pop();
	const startStr = parts.pop();
	const file = parts.join(":");
	if (!file || !startStr || !endStr) {
		return null;
	}
	const startLine = Number.parseInt(startStr, 10);
	const endLine = Number.parseInt(endStr, 10);
	if (!Number.isFinite(startLine) || !Number.isFinite(endLine)) {
		return null;
	}
	return { file, startLine, endLine, verified: true };
}

interface CitationMarkdownProps {
	content: string;
	onSelectCitation: (citation: Citation) => void;
}

export function CitationMarkdown({
	content,
	onSelectCitation,
}: CitationMarkdownProps) {
	return (
		<div className="md-body">
			<Markdown
				remarkPlugins={[remarkGfm]}
				components={{
					h1: ({ children }) => <h2 className="md-h">{children}</h2>,
					h2: ({ children }) => <h3 className="md-h">{children}</h3>,
					h3: ({ children }) => <h4 className="md-h">{children}</h4>,
					p: ({ children }) => <p className="md-p">{children}</p>,
					ul: ({ children }) => <ul className="md-list">{children}</ul>,
					ol: ({ children }) => <ol className="md-list">{children}</ol>,
					code: ({ className, children }) =>
						className ? (
							<pre className="md-code-block">
								<code className={className}>{children}</code>
							</pre>
						) : (
							<code className="md-inline-code">{children}</code>
						),
					a: ({ href, children }) => {
						const citation = parseCitationHref(href);
						if (citation) {
							return (
								<button
									type="button"
									className="citation-chip"
									onClick={() => onSelectCitation(citation)}
								>
									{children}
								</button>
							);
						}
						return (
							<a href={href} target="_blank" rel="noreferrer">
								{children}
							</a>
						);
					},
				}}
			>
				{linkifyCitations(content)}
			</Markdown>
		</div>
	);
}
