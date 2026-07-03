import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api-auth";
import { getGateway } from "@/lib/ai-gateway/gateway";

export const maxDuration = 60;

const schema = z.object({ query: z.string().min(2).max(500) });

interface SearchHit {
  id: string;
  content: string;
  type: string;
  source_id: string | null;
  created_at: string;
  similarity: number | null;
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  const { query } = body.data;

  const gateway = await getGateway(supabase, user.id);
  const hits = new Map<string, SearchHit>();
  let semantic = false;

  // Semantic search when an embedding provider is available
  const embedding = await gateway.embed(query).catch(() => null);
  if (embedding) {
    semantic = true;
    const { data: matches } = await supabase.rpc("aik_match_ideas", {
      query_embedding: JSON.stringify(embedding),
      match_count: 20,
    });
    for (const m of (matches ?? []) as SearchHit[]) {
      if ((m.similarity ?? 0) >= 0.25) hits.set(m.id, m);
    }
  }

  // Keyword search always runs (also the fallback when no embeddings exist)
  const { data: keywordMatches } = await supabase
    .from("aik_ideas")
    .select("id, content, type, source_id, created_at")
    .ilike("content", `%${query}%`)
    .order("created_at", { ascending: false })
    .limit(20);
  for (const m of keywordMatches ?? []) {
    if (!hits.has(m.id)) hits.set(m.id, { ...m, similarity: null });
  }

  const results = [...hits.values()].sort(
    (a, b) => (b.similarity ?? 0.99) - (a.similarity ?? 0.99)
  );

  // Enrich with source titles and link counts
  const sourceIds = [...new Set(results.map((r) => r.source_id).filter(Boolean))] as string[];
  const ideaIds = results.map((r) => r.id);

  const [{ data: sources }, { data: links }] = await Promise.all([
    sourceIds.length
      ? supabase.from("aik_sources").select("id, title, type").in("id", sourceIds)
      : Promise.resolve({ data: [] as { id: string; title: string; type: string }[] }),
    ideaIds.length
      ? supabase.from("aik_idea_links").select("idea_a_id, idea_b_id").or(
          `idea_a_id.in.(${ideaIds.join(",")}),idea_b_id.in.(${ideaIds.join(",")})`
        )
      : Promise.resolve({ data: [] as { idea_a_id: string; idea_b_id: string }[] }),
  ]);

  const sourceMap = new Map((sources ?? []).map((s) => [s.id, s]));
  const linkCounts = new Map<string, number>();
  for (const l of links ?? []) {
    linkCounts.set(l.idea_a_id, (linkCounts.get(l.idea_a_id) ?? 0) + 1);
    linkCounts.set(l.idea_b_id, (linkCounts.get(l.idea_b_id) ?? 0) + 1);
  }

  return NextResponse.json({
    semantic,
    results: results.slice(0, 20).map((r) => ({
      ...r,
      source: r.source_id ? sourceMap.get(r.source_id) ?? null : null,
      connections: linkCounts.get(r.id) ?? 0,
    })),
  });
}
