# AI Knowledge Graph

Personal knowledge graph: capture anything (URLs, PDFs, text, voice, ideas), let AI extract atomic ideas, link them semantically, and synthesize weekly insights. All AI calls run through a provider-agnostic gateway — you choose the provider and bring your own key.

## Stack

- Next.js 14 (App Router) + TypeScript + Tailwind CSS
- Supabase (shared **my-common** project) — all tables prefixed `aik_`, RLS enforced per user
- pgvector for 1536-dim embeddings and cosine similarity search
- AI Gateway: Groq / Anthropic / OpenAI / Ollama behind one interface

## Run locally

```bash
npm install
npm run dev   # http://localhost:3000
```

`.env.local` is already configured (Supabase URL, anon key, `APP_ENCRYPTION_KEY`). No service-role key is used — all data access goes through user sessions and RLS.

## First-time setup

1. Sign up / sign in (Supabase email auth).
2. Go to **Settings**, pick a provider:
   - **Groq** — free tier, needed for idea extraction and voice transcription (Whisper).
   - **Ollama** — fully local and free (`ollama serve`, default `http://localhost:11434`).
   - **Anthropic / OpenAI** — paid, bring your own key.
3. Optional but recommended: add an **OpenAI key for embeddings** (or run Ollama with `ollama pull nomic-embed-text`). Embeddings power semantic search and auto-linking; without them the app degrades to keyword search and skips linking.
4. Click **Test connection**, then **Save settings**. Keys are AES-256-GCM encrypted before storage.

## How it works

```
capture (URL / PDF / text / voice / idea)
  → aik_sources
  → Gateway.call("extract", …)        → 3-7 atomic ideas → aik_ideas
  → Gateway.embed(idea)               → pgvector embedding
  → aik_match_ideas RPC (cosine sim)  → links > 0.6 → aik_idea_links
```

- **Dashboard** — quick capture, today's captures, top connections, latest synthesis
- **Search** — semantic (pgvector) + keyword (ILIKE), merged and ranked
- **Browse** — every source with its extracted ideas
- **Syntheses** — manual trigger; AI summarizes the last 7 days of ideas
- **Settings** — provider/model/backup selection, encrypted keys, monthly usage (requests, cost, latency, success rate)

## AI Gateway (`lib/ai-gateway/`)

- `gateway.ts` — orchestration: loads per-user config, decrypts keys, retry → fallback → cache → usage logging
- `providers/` — groq, anthropic, openai, ollama, all implementing one `AIProvider` interface via raw `fetch`
- `retry.ts` — 3 attempts, 1s/2s/4s backoff, only on 429/5xx/network errors
- `cache.ts` — in-memory, 1h TTL, keyed on provider+model+prompt
- `usage-tracker.ts` — logs tokens/cost/latency to `aik_ai_usage`

Never call a provider directly from a component or route — always go through `getGateway(supabase, userId)`.

## Database (Supabase `my-common`, prefix `aik_`)

| Table | Purpose |
|---|---|
| `aik_sources` | Captured items (url/pdf/text/voice/idea) |
| `aik_ideas` | Atomic ideas + `vector(1536)` embedding |
| `aik_idea_links` | Auto-links with strength + reason |
| `aik_provider_config` | Per-user provider/model + encrypted keys (JSONB) |
| `aik_ai_usage` | Per-call token/cost/latency log |
| `aik_syntheses` | Weekly synthesis markdown |

Plus the `aik_match_ideas(query_embedding, match_count, exclude_id)` RPC for cosine-similarity search (SECURITY INVOKER — RLS applies).

## Deploy to Vercel

1. Push to a Git repo, import in Vercel.
2. Set env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_ENCRYPTION_KEY` (same value as local, or all stored keys become undecryptable), `NEXT_PUBLIC_APP_URL`.
3. Deploy. Long-running routes declare `maxDuration` (needs a plan that allows >10s functions for large PDFs/URLs).

## Not built yet (future)

Graph visualization, scheduled weekly synthesis (cron), AI chat over the graph, export, batch upload.
