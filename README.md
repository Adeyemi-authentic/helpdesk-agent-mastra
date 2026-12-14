# Helpdesk Agent (Mastra)

A TypeScript rebuild of my [Helpdesk RAG](https://helpdesk-rag.onrender.com) (originally Python + FastAPI) as a **Mastra agent**.
It answers IT questions only from the company knowledge base, cites a verbatim quote for every claim,
refuses when the docs don't cover the question, and remembers the conversation.

**Try it:** https://helpdesk-agent-mastra.onrender.com (a plain chat page, no Mastra Studio needed; the free instance can take ~50 s to wake)

## How it works

```
user ─▶ helpdesk-agent (Claude Haiku 5.5, memory: last 10 messages)
          │  tool call
          ▼
        search-helpdesk-docs
          ├─ BM25 keyword ranking ─┐
          ├─ Voyage dense ranking ─┴─▶ Reciprocal Rank Fusion ─▶ Voyage rerank (top 5)
          └─ confidence gate: top rerank score < 0.55 ─▶ return no passages ─▶ agent refuses
          ▼
        answer with [n] markers + "Sources:" lines:  [n] file.txt: "exact quote"
```

- **Retrieval is bundled into the server.** `npm run ingest` chunks and embeds the docs once into
  `src/mastra/rag/corpus.generated.ts`, so the deployed agent needs no vector database.
- **Defence in depth:** the gate gives the model nothing to answer from when retrieval is weak,
  the instructions forbid general knowledge, and the citation scorer proves the quotes are real.

## Evals (`npm run eval`)

Same labelled set as the Python version, run with Mastra `runEvals`:

| Check | What it measures |
|---|---|
| `correct-behaviour` | 6 answerable questions must contain a known gold fact; 5 out-of-scope questions must be refused |
| `citation-accuracy` | every quoted span must be a genuine substring of the cited file |
| gates | the search tool was called; no tool errors |
| multi-turn | "I tried that and it still drops. what's next?" must be answered using memory of turn 1 |

Results are written to `results/eval-YYYY-MM-DD.json`.

## Run it

```bash
cp .env.example .env      # add ANTHROPIC_API_KEY and VOYAGE_API_KEY
npm install
npm run ingest            # build the search index
npm run dev               # Mastra Studio at http://localhost:4111
npm run eval
```

## Deploy (Render)

`render.yaml` is a Render Blueprint: build `npm ci && npm run build`, start `npm start`.
Set `ANTHROPIC_API_KEY` and `VOYAGE_API_KEY` in the Render dashboard. The server serves:

- `/` and `/try` – a single-file chat page (`src/mastra/server/chat-page.ts`); under `npm run dev` it is only at `/try`, so Studio keeps `/`
- `POST /chat` – `{ message, threadId }` → `{ text }`, 500-char cap
- `/api/*` – the standard Mastra agent API

Every POST is rate-limited per IP (`RATE_LIMIT_PER_HOUR`, default 30) so a public link can't drain the keys.
Conversation memory uses a local LibSQL file, which resets on each redeploy; set `TURSO_DATABASE_URL`
and `TURSO_AUTH_TOKEN` to keep it.
