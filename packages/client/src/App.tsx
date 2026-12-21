import { Compass } from "lucide-react";
import { Link, Route, Routes } from "react-router-dom";
import { useHealth } from "./hooks/useHealth";
import { ChatPage } from "./pages/ChatPage";
import { RepositoriesPage } from "./pages/RepositoriesPage";

export default function App() {
	const { isHealthy } = useHealth();

	return (
		<div className="app-shell">
			<header className="topbar">
				<Link to="/" className="brand">
					<span className="brand-icon">
						<Compass size={17} />
					</span>
					<span>CodeCompass</span>
				</Link>

				<div className="health-pill">
					<span className={`dot ${isHealthy ? "ok" : "err"}`} />
					<span>{isHealthy ? "API Connected" : "API Unavailable"}</span>
				</div>
			</header>

			<Routes>
				<Route path="/" element={<RepositoriesPage />} />
				<Route path="/repos/:repoId/chat" element={<ChatPage />} />
			</Routes>
		</div>
	);
}
