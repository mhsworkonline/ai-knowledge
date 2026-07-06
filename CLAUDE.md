# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Personal knowledge graph app: capture URLs/PDFs/text/voice/ideas → AI extracts 3–7 atomic ideas per source → embeds them → auto-links semantically similar ideas → on-demand 7-day syntheses. Next.js 14 App Router + TypeScript + Tailwind + Supabase. Single-user-per-account, multi-tenant via RLS.

## Commands

```bash
npm run dev      # http://localhost:3000
npm run build    # also the de-facto type check — there are no tests
npm run lint
node deploy.js "msg"   # commits ALL changes and pushes to GitHub main — never run unprompted
```

No test framework is set up. Verify changes with `npm run build` and by exercising the app.

## Critical constraints (violating these breaks the app or the shared DB)

- **Database is the shared Supabase project `my-common`** (id `jplobtwvjxfwlfmfsyku`), not a dedicated project. Other apps share it. **Every table/function/index for this app must be prefixed `aik_`.** Never create unprefixed tables, never touch non-`aik_` tables.
- **The schema lives only in Supabase — there are no migration files in this repo.** It was applied via the Supabase MCP tools. To change schema, apply a migration through those tools (or SQL editor) and update README's table list. The `aik_match_ideas(query_embedding, match_count, exclude_id)` RPC does cosine search and is SECURITY INVOKER so RLS applies.
- **No service-role key anywhere.** All DB access uses the anon key + user session cookies; RLS (`user_id = auth.uid()`) is the only tenant isolation. Don't introduce a service-role client.
- **All AI calls go through the Gateway** (`getGateway(supabase, userId)` from `lib/ai-gateway/gateway.ts`). Never `fetch` a provider API from a route or component directly. The one sanctioned exception already in the code: `groqTranscribe` (Whisper) is imported directly in `app/api/capture/voice/route.ts` because transcription isn't part of the `AIProvider` interface.
- **`APP_ENCRYPTION_KEY` (base64, 32 bytes) encrypts user API keys** (AES-256-GCM, format `iv:authTag:ciphertext`, `lib/crypto.ts`). Rotating/losing it makes every stored key undecryptable — `loadProviderConfig` silently skips keys that fail to decrypt, so the symptom is "provider suddenly unconfigured", not an error.

## Architecture

### AI Gateway (`lib/ai-gateway/`)

Provider-agnostic BYO-key design: users pick Groq/Anthropic/OpenAI/Ollama in Settings; config + encrypted keys live per-user in `aik_provider_config` (keys in a JSONB map). Call path in `Gateway.call()`:

cache check (in-memory, 1h, keyed provider+model+prompt) → primary provider with retry (3 attempts, 1s/2s/4s, only 429/5xx/network) → backup provider if configured → usage logged to `aik_ai_usage` (tokens, estimated cost from static price tables, latency, success).

- Providers implement `AIProvider` (`types.ts`) using raw `fetch` — no SDKs, deliberately.
- Ollama has no API key; its credential slot carries the base URL.
- Default config (user never saved settings): Groq + llama-3.3-70b-versatile, no keys → calls fail with a clear error until Settings is filled in.

### Embeddings — the deliberate hack

Schema is `vector(1536)` (OpenAI text-embedding-3-small). `Gateway.embed()` tries OpenAI (if key stored), else local Ollama (`nomic-embed-text`, 768-dim). `normalizeEmbedding()` **zero-pads or truncates any vector to 1536** so Ollama vectors fit the same column. Consequence: OpenAI and Ollama embeddings are not comparable to each other — mixing providers over time degrades similarity quality. Known trade-off, accepted for simplicity.

`embed()` returning `null` (no OpenAI key, Ollama down) is a **normal state, not an error**: search falls back to keyword ILIKE, capture skips auto-linking. Preserve this graceful degradation in anything you add.

### Capture pipeline (`lib/knowledge/pipeline.ts`)

Every capture route converges on `processSource()`: extract ideas (prompt asks for strict JSON; `parseIdeas` defensively regex-extracts the first `{...}` blob because models wrap JSON in fences) → embed each idea → insert into `aik_ideas` → RPC match → upsert links with similarity ≥ 0.6 into `aik_idea_links`. Link rows use **canonically sorted (idea_a_id, idea_b_id)** so the UNIQUE constraint dedupes both directions — keep that ordering.

Content is truncated before extraction (12k chars into the prompt; URL fetch caps at 50k). Voice capture requires a Groq key specifically (Whisper); PDF text comes from `unpdf`.

### Auth & data flow

- `middleware.ts` guards **pages only** and deliberately skips `/api/*`; every API route self-authenticates via `requireUser()` (`lib/api-auth.ts`). New routes must call it first.
- Server components (`app/(app)/*/page.tsx`, all `force-dynamic`) query Supabase directly for reads; mutations go through `/api/*` routes called from client components in `components/`.
- Settings GET never returns key material — only `keysStored: string[]`. The POST merges: only providers present in `apiKeys` are touched; empty string deletes a stored key.

## Fragile areas / known limitations

- `lib/knowledge/fetch-url.ts` is regex-based HTML→text (no readability lib). Fails on JS-rendered pages; returns error if <100 chars of text. Don't "fix" edge cases by adding a headless browser — out of scope by design.
- Model lists exist **twice**: `lib/ai-gateway/providers/*.ts` (server, with pricing) and `lib/provider-models.ts` (client-safe copy for the Settings form). Adding/removing a model requires updating both, plus pricing in the provider file.
- `cache.ts` is per-process memory — fine on a single Vercel instance/dev, silently ineffective across serverless cold starts. Accepted.
- Long routes declare `maxDuration` (60–120s); Vercel Hobby caps lower, so large PDFs/URLs may time out there.
- Cost figures in `aik_ai_usage` are estimates from hardcoded per-1k-token prices; they drift as providers reprice.

## Maintenance map

- Adding a provider: implement `AIProvider` in `lib/ai-gateway/providers/`, register in `provider-factory.ts`, add to `ProviderName` union in `types.ts`, mirror models in `lib/provider-models.ts`, extend `providerEnum` in `app/api/settings/route.ts`.
- Adding a capture type: new route under `app/api/capture/`, normalize to `{title, content}`, insert `aik_sources` row, call `processSource()` — everything downstream is shared.
- Changing extraction behavior: prompt + `parseIdeas` in `lib/knowledge/pipeline.ts`; keep the defensive JSON parsing.
- Changing link threshold/count: `LINK_THRESHOLD` in `pipeline.ts` (0.6) and search's floor (0.25) in `app/api/search/route.ts` are independent knobs.
- Schema change: Supabase migration first (remember `aik_` prefix + RLS policy on `user_id`), then code.

## Future work explicitly deferred (per README)

Graph visualization, scheduled weekly synthesis (cron), AI chat over the graph, export, batch upload.
