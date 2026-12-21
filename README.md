# CodeCompass

CodeCompass is a full-stack **Agentic RAG** web app built with **MERN + TypeScript (strict mode)**, **LangChain.js**, **`ts-morph`**, **`simple-git`**, **`zod`**, and **MongoDB Atlas Local**.

Index any Git repository (URL or local path) using AST-aware chunking, search it with hybrid retrieval (`$vectorSearch` + BM25 `$search` + Reciprocal Rank Fusion), and ask questions answered by a tool-calling agent with **verified `[file:Lstart-Lend]` citations**, **SSE token streaming**, a **clickable syntax-highlighted code viewer**, and a **live tool-trace panel**.

---

## Features

- **AST-aware ingestion:** Parses `.ts`, `.tsx`, `.js`, and `.jsx` with `ts-morph` (one chunk per top-level declaration with JSDoc + synthetic headers), splits declarations over 1,500 tokens at statement boundaries, and chunks `*.md` / `package.json` with `@langchain/textsplitters`.
- **Background indexing & progress:** `POST /api/v1/repos` returns `{ repoId, jobId }` immediately; UI polls `GET /api/v1/jobs/:id` with live progress.
- **Incremental sync:** `POST /api/v1/repos/:id/sync` diffs `commitSha` via `simple-git`, re-embeds only changed files, removes deleted/renamed vectors, and reports `{ added, updated, deleted, skipped }`.
- **Hybrid retrieval:** Runs MongoDB `$vectorSearch` and BM25 `$search` in parallel, merges results with **RRF**, supports `fileGlob` / `kind` / `module` filters, and optionally re-ranks the top 20 results to top 5 with the LLM.
- **Tool-calling agent:** Custom LangChain.js loop (up to 6 iterations with `AbortController`) using 5 Zod-typed tools: `search_code`, `get_symbol`, `find_references`, `read_file`, and `git_history`.
- **Citation verification:** Extracts `[path/to/file.ts:L10-L48]` citations and validates every cited line range against lines the agent actually retrieved or read.
- **Flexible AI providers:** Switchable via env between **Ollama** (`qwen2.5-coder` / `llama3.1` + `nomic-embed-text`), **Gemini** (`@langchain/google-genai`), and **OpenAI / OpenAI-compatible** APIs (e.g. Groq). Supports mixing `CHAT_PROVIDER` and `EMBED_PROVIDER`.
- **React frontend (`packages/client`):** Repositories page, Chat page with SSE streaming, GitHub-Flavored Markdown (`react-markdown` + `remark-gfm`), clickable citation chips, syntax-highlighted Code Viewer (`prism-react-renderer`), Tool Trace panel, and React Query hooks.

---

## Screenshots

> Add your screenshots to `docs/screenshots/` and uncomment the image paths below (or replace them with your filenames).

### Repositories Page
<!-- ![Repositories Page](docs/screenshots/repositories.png) -->
*Placeholder: Add a repository, watch live indexing progress, trigger sync, or delete.*

### Chat & Tool Trace Panel
<!-- ![Chat and Tool Trace](docs/screenshots/chat-tool-trace.png) -->
*Placeholder: Streaming answer with verified citation chips and live tool-call trace.*

### Code Viewer (Clickable Citations)
<!-- ![Code Viewer](docs/screenshots/code-viewer.png) -->
*Placeholder: Clicking a citation opens the file at the exact highlighted line range.*

---

## Architecture

```mermaid
flowchart LR
    UI["React Client (Vite :5173)"] -- "/api/v1 (REST + SSE)" --> API["Express Server (:3000)"]
    API --> IDX["Indexer (simple-git + ts-morph + p-limit)"]
    IDX --> DB[("MongoDB Atlas Local\nchunks, symbols, references, repos, jobs")]
    API --> AGENT["Agent Loop (max 6 steps, AbortController)"]
    AGENT --> TOOLS["5 Zod-typed Tools"]
    TOOLS --> RET["Hybrid Retriever\n($vectorSearch + BM25 + RRF + LLM Rerank)"]
    RET --> DB
    AGENT --> VERIFY["Citation Verifier\n[file:Lstart-Lend]"]
    VERIFY -- "SSE Stream" --> UI
```

### Project Structure

```text
code_compass/
├── packages/
│   ├── shared/                 # Shared Zod schemas, constants, and TS types
│   ├── server/
│   │   └── src/
│   │       ├── agent/          # Tool loop, system prompt, citation verifier
│   │       ├── chunker/        # ts-morph AST chunker, markdown chunker, naive chunker
│   │       ├── config/         # Env validation, MongoDB, Pino logger, AI providers
│   │       ├── controllers/    # Thin HTTP handlers (repos, jobs, ask)
│   │       ├── eval/           # Evaluation harness runner
│   │       ├── indexer/        # Git client, background job, sync service, file viewer
│   │       ├── middlewares/    # Validation, request logger, error handler
│   │       ├── models/         # MongoDB collections & indexes (vector + text + B-tree)
│   │       ├── repositories/   # VectorStore, repo, job, symbol, reference repos
│   │       ├── retrieval/      # BM25, RRF, LLM reranker, hybrid retriever
│   │       ├── routes/         # Express routers (/api/v1/*)
│   │       ├── tools/          # search_code, get_symbol, find_references, read_file, git_history
│   │       └── __tests__/      # Vitest unit tests + Supertest API integration test
│   └── client/
│       └── src/
│           ├── api/            # Fetch + ReadableStream SSE client
│           ├── components/     # CitationMarkdown, CodeViewerPanel, ToolTracePanel (+ RTL test)
│           ├── hooks/          # useHealth, useRepos, useJobProgress, useRepoFile, useChatStream
│           └── pages/          # RepositoriesPage, ChatPage
├── eval/                       # questions.yaml, results.md, results.json
├── testdata/                   # Sample TypeScript repo and golden-qa.yaml
├── docker-compose.yaml
└── README.md
```

---

## Setup

### Prerequisites
- **Docker** and **Docker Compose**
- **Ollama** (optional, for local models/embeddings) or an API key for **Gemini** / **OpenAI** / **Groq**

### 1. Configure environment

Copy the server example env file:

```bash
cp packages/server/.env.example packages/server/.env
```

Choose your AI provider setup in `packages/server/.env`:

#### Option A: 100% Local with Ollama
```env
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://host.docker.internal:11434
OLLAMA_CHAT_MODEL=qwen2.5-coder
OLLAMA_EMBED_MODEL=nomic-embed-text
EMBEDDING_DIMENSIONS=768
```
Pull the models on your host machine:
```bash
ollama pull qwen2.5-coder
ollama pull nomic-embed-text
OLLAMA_KEEP_ALIVE=30m ollama serve
```

#### Option B: Gemini Chat + Local Ollama Embeddings (Recommended for low RAM)
```env
CHAT_PROVIDER=gemini
EMBED_PROVIDER=ollama
GEMINI_API_KEY=your_gemini_api_key
GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
OLLAMA_BASE_URL=http://host.docker.internal:11434
OLLAMA_EMBED_MODEL=nomic-embed-text
EMBEDDING_DIMENSIONS=768
```

#### Option C: OpenAI or Groq (OpenAI-compatible)
```env
CHAT_PROVIDER=openai
EMBED_PROVIDER=ollama
OPENAI_API_KEY=your_api_key
OPENAI_BASE_URL=https://api.groq.com/openai/v1   # omit for OpenAI
OPENAI_CHAT_MODEL=openai/gpt-oss-120b
EMBEDDING_DIMENSIONS=768
```

### 2. Run with Docker Compose

```bash
docker compose up --build
```

- **Frontend:** http://localhost:5173
- **API:** http://localhost:3000/api/v1
- **MongoDB Atlas Local:** `mongodb://localhost:27017`

---

## REST API (`/api/v1`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/health` | Service and MongoDB health check |
| `POST` | `/api/v1/repos` | Start indexing a repo (`{ url }` or `{ path }`), returns `{ repoId, jobId }` |
| `GET` | `/api/v1/repos` | List indexed repositories |
| `POST` | `/api/v1/repos/:id/sync` | Incremental sync against last `commitSha` |
| `DELETE` | `/api/v1/repos/:id` | Delete repository, chunks, symbols, references, and jobs |
| `GET` | `/api/v1/repos/:id/file` | Read file contents for citation viewer (`?path=...&startLine=...&endLine=...`) |
| `GET` | `/api/v1/jobs/:id` | Indexing job status and progress |
| `POST` | `/api/v1/ask` | Ask a question (`{ repoId, question, stream }`); streams SSE when `stream: true` |

### `curl` Examples

```bash
# Health check
curl http://localhost:3000/api/v1/health

# Index a Git repository
curl -X POST http://localhost:3000/api/v1/repos \
  -H "Content-Type: application/json" \
  -d '{"url": "https://github.com/colinhacks/zod.git"}'

# Poll indexing job progress
curl http://localhost:3000/api/v1/jobs/<JOB_ID>

# List indexed repositories
curl http://localhost:3000/api/v1/repos

# Incremental sync
curl -X POST http://localhost:3000/api/v1/repos/<REPO_ID>/sync

# Ask a question (JSON response)
curl -X POST http://localhost:3000/api/v1/ask \
  -H "Content-Type: application/json" \
  -d '{"repoId": "<REPO_ID>", "question": "Where is request validation handled?", "stream": false}'

# Ask a question (SSE streaming)
curl -N -X POST http://localhost:3000/api/v1/ask \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{"repoId": "<REPO_ID>", "question": "How does ZodError format issues?", "stream": true}'

# Delete a repository
curl -X DELETE http://localhost:3000/api/v1/repos/<REPO_ID>
```

---

## Testing

Run all unit, API integration, and React component tests:

```bash
pnpm test
```

- **Server unit tests (`packages/server/src/__tests__/`):** 12 Vitest tests covering `TsMorphChunker`, `NaiveChunker`, `reciprocalRankFusion`, `verifyCitations`, and `parseGitDiffNameStatus`.
- **API integration test (`api.integration.test.ts`):** 4 Supertest tests covering `/api/v1/health`, Zod request validation, and structured `404` responses.
- **Client component test (`ToolTracePanel.test.tsx`):** 3 React Testing Library tests covering empty state, rendered trace metadata, and active running indicator.

Sample test repository and golden Q&A live in [`testdata/`](./testdata/).

---

## Evaluation Harness

`eval/questions.yaml` defines 20 questions pinned against `colinhacks/zod` at tag `v3.24.1`.

Run inside the server container (results are saved incrementally to `eval/results.md` and `eval/results.json`):

```bash
# Run all 3 configurations
docker compose exec server pnpm eval

# Or run one configuration at a time
docker compose exec server pnpm eval -- --config naive
docker compose exec server pnpm eval -- --config ast
docker compose exec server pnpm eval -- --config ast-hybrid-rerank

# Quick smoke test
docker compose exec server pnpm eval -- --config ast-hybrid-rerank --limit 2
```

### Benchmark Results (`colinhacks/zod @ v3.24.1`)

| Configuration | Hit@5 | Citation Validity | Answer Pass Rate* | Avg Latency* | Avg Tool Calls* |
|---|---:|---:|---:|---:|---:|
| 1. Naive character chunking | 50.0% | 80.0% | 20.0% | 1.51s | 0.90 |
| 2. AST chunking | 55.0% | 100.0% | 15.0% | 1.68s | 0.80 |
| 3. AST chunking + hybrid retrieval + re-rank | 70.0% | 97.1% | 15.0% | 2.12s | 0.45 |

*\*Note: This recorded run hit provider free-tier `429` rate limits on 16–17/20 LLM answer calls, which lowered Answer Pass Rate while Hit@5 and Citation Validity (computed on retrieved/returned citations) clearly show the jump from **50% → 55% → 70%** Hit@5 and **80% → 97–100%** Citation Validity. Re-run each config individually with fresh quota to refresh `eval/results.md`.*

---

## Design Decisions

- **Native MongoDB driver over Mongoose:** Avoids maintaining duplicate schemas alongside Zod schemas in `@codecompass/shared`, and gives direct control over `$vectorSearch`, `$search`, and multi-document transactions (`withTransaction`).
- **Custom agent loop over legacy `AgentExecutor`:** Gives direct control over `maxIterations` (6), `AbortController` timeouts, SSE events (`tool_start` / `tool_end` / `token` / `citations` / `done`), `toolTrace` timings, and collecting exact `seenRanges` for citation verification.
- **Provider abstraction via LangChain.js + split `CHAT_PROVIDER` / `EMBED_PROVIDER`:** Decouples business logic from AI vendors and lets you pair a fast cloud chat model (Gemini/Groq/OpenAI) with lightweight local `nomic-embed-text` embeddings (no rate limits).
- **Embedding length guard (`MAX_EMBED_CHARS = 5000`):** Prevents oversized AST declarations from exceeding local embedding model context limits while keeping full chunk content intact in MongoDB for BM25 and citation display.
- **Strict error sanitization:** Internal/backend error messages and stack traces are logged via Pino with a request ID and never leaked in API error responses.
- **Thin controllers + layered architecture:** Controllers only handle HTTP/SSE concerns; domain logic lives in `indexer/`, `chunker/`, `retrieval/`, `tools/`, and `agent/`, with data access in `repositories/`.
- **SSE via `fetch` + `ReadableStream`:** Supports `POST` JSON bodies, custom headers, and `AbortController` cancellation (unlike `EventSource`, which is `GET`-only).
