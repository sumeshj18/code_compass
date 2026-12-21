import type { Citation } from "@codecompass/shared";
import {
	ArrowLeft,
	FileCode2,
	Loader2,
	Send,
	Sparkles,
	Wrench,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { CitationMarkdown } from "../components/CitationMarkdown";
import { CodeViewerPanel } from "../components/CodeViewerPanel";
import { ToolTracePanel } from "../components/ToolTracePanel";
import { useChatStream } from "../hooks/useChatStream";

export function ChatPage() {
	const { repoId = "" } = useParams();
	const location = useLocation();
	const repoName =
		(location.state as { repoName?: string } | null)?.repoName ?? "Repository";

	const [question, setQuestion] = useState("");
	const [activeTab, setActiveTab] = useState<"trace" | "code">("trace");
	const [selectedCitation, setSelectedCitation] = useState<Citation | null>(
		null,
	);
	const {
		messages,
		errorMsg,
		isStreaming,
		activeTool,
		latestTrace,
		sendQuestion,
	} = useChatStream(repoId);

	function openCitation(citation: Citation) {
		setSelectedCitation(citation);
		setActiveTab("code");
	}

	async function handleSubmit(e: FormEvent) {
		e.preventDefault();
		if (!question.trim() || isStreaming) {
			return;
		}
		const current = question;
		setQuestion("");
		setActiveTab("trace");
		await sendQuestion(current);
	}

	return (
		<div className="chat-layout">
			<section className="chat-pane">
				<div className="chat-header">
					<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
						<Link to="/" className="btn" style={{ padding: "5px 10px" }}>
							<ArrowLeft size={14} />
							Repos
						</Link>
						<strong>{repoName}</strong>
					</div>
					{isStreaming && (
						<span className="repo-meta">
							<Loader2 size={13} className="spin" /> Thinking…
						</span>
					)}
				</div>

				<div className="chat-messages">
					{errorMsg && <div className="error-banner">{errorMsg}</div>}

					{messages.length === 0 ? (
						<div className="state-box" style={{ marginTop: 40 }}>
							<Sparkles size={24} />
							<p>
								Ask a question about <strong>{repoName}</strong> — e.g.{" "}
								<em>"Where is request validation handled?"</em>
							</p>
						</div>
					) : (
						messages.map((msg) => (
							<div
								key={msg.id}
								className={`msg ${msg.role === "user" ? "msg-user" : "msg-assistant"}`}
							>
								{msg.role === "assistant" ? (
									<>
										{msg.content ? (
											<CitationMarkdown
												content={msg.content}
												onSelectCitation={openCitation}
											/>
										) : msg.isStreaming ? (
											<span className="repo-meta">
												<Loader2 size={13} className="spin" /> Retrieving code…
											</span>
										) : (
											<span className="repo-meta">No response received.</span>
										)}

										{msg.citations.length > 0 && (
											<div className="citation-list">
												{msg.citations.map((c, idx) => (
													<button
														key={`${c.file}:${c.startLine}-${c.endLine}-${idx}`}
														type="button"
														className={`citation-chip${c.verified ? "" : " unverified"}`}
														onClick={() => openCitation(c)}
													>
														<FileCode2 size={11} />
														{c.file}:L{c.startLine}-L{c.endLine}
													</button>
												))}
											</div>
										)}
									</>
								) : (
									msg.content
								)}
							</div>
						))
					)}
				</div>

				<form className="chat-input-bar" onSubmit={handleSubmit}>
					<input
						className="input"
						type="text"
						placeholder="Ask anything about this repository…"
						value={question}
						onChange={(e) => setQuestion(e.target.value)}
						disabled={isStreaming}
					/>
					<button
						type="submit"
						className="btn btn-primary"
						disabled={isStreaming || !question.trim()}
					>
						{isStreaming ? (
							<Loader2 size={15} className="spin" />
						) : (
							<Send size={15} />
						)}
						Send
					</button>
				</form>
			</section>

			<aside className="side-pane">
				<div className="side-tabs">
					<button
						type="button"
						className={`side-tab${activeTab === "trace" ? " active" : ""}`}
						onClick={() => setActiveTab("trace")}
					>
						<Wrench size={14} />
						Tool Trace ({latestTrace.length})
					</button>
					<button
						type="button"
						className={`side-tab${activeTab === "code" ? " active" : ""}`}
						onClick={() => setActiveTab("code")}
					>
						<FileCode2 size={14} />
						Code Viewer
					</button>
				</div>

				<div className="side-body">
					{activeTab === "trace" ? (
						<ToolTracePanel traces={latestTrace} activeTool={activeTool} />
					) : (
						<CodeViewerPanel repoId={repoId} citation={selectedCitation} />
					)}
				</div>
			</aside>
		</div>
	);
}
