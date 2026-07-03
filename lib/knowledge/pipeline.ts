import type { SupabaseClient } from "@supabase/supabase-js";
import type { Gateway } from "@/lib/ai-gateway/gateway";

export interface ExtractedIdea {
  idea: string;
  confidence: number;
  type: string;
}

const IDEA_TYPES = ["insight", "fact", "opinion", "question", "action"];
const LINK_THRESHOLD = 0.6;

/** Ask the gateway to pull 3-7 atomic ideas out of raw content. */
export async function extractIdeas(
  gateway: Gateway,
  title: string,
  content: string
): Promise<ExtractedIdea[]> {
  const prompt = `Extract 3-7 atomic ideas from the following content. An atomic idea is a single, self-contained insight that stands on its own without the source.

Respond with ONLY a JSON object of this exact shape (no markdown, no commentary):
{"ideas": [{"idea": "...", "confidence": 0.9, "type": "insight"}]}

- "confidence": 0 to 1, how clearly the content supports the idea
- "type": one of ${IDEA_TYPES.join(", ")}

Title: ${title}

Content:
${content.slice(0, 12000)}`;

  const result = await gateway.call("extract", prompt, { json: true, maxTokens: 2048 });
  return parseIdeas(result.text);
}

function parseIdeas(text: string): ExtractedIdea[] {
  // Defensive parse: models sometimes wrap JSON in fences or prose.
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[0]);
    const raw: unknown[] = Array.isArray(parsed) ? parsed : parsed.ideas ?? [];
    return raw
      .filter((i): i is Record<string, unknown> => typeof i === "object" && i !== null)
      .map((i) => ({
        idea: String(i.idea ?? i.content ?? "").trim(),
        confidence: typeof i.confidence === "number" ? Math.min(1, Math.max(0, i.confidence)) : 0.8,
        type: IDEA_TYPES.includes(String(i.type)) ? String(i.type) : "insight",
      }))
      .filter((i) => i.idea.length > 0)
      .slice(0, 7);
  } catch {
    return [];
  }
}

/**
 * Full pipeline for a captured source: extract ideas, embed, store, auto-link.
 * Returns the stored idea rows. Linking is skipped when no embedding provider exists.
 */
export async function processSource(
  supabase: SupabaseClient,
  gateway: Gateway,
  userId: string,
  sourceId: string,
  title: string,
  content: string
): Promise<{ ideas: { id: string; content: string }[]; linked: number; embeddingsAvailable: boolean }> {
  const extracted = await extractIdeas(gateway, title, content);
  const stored: { id: string; content: string }[] = [];
  let linked = 0;
  let embeddingsAvailable = false;

  for (const item of extracted) {
    const embedding = await gateway.embed(item.idea).catch(() => null);
    if (embedding) embeddingsAvailable = true;

    const { data: idea, error } = await supabase
      .from("aik_ideas")
      .insert({
        user_id: userId,
        source_id: sourceId,
        content: item.idea,
        confidence: item.confidence,
        type: item.type,
        embedding: embedding ? JSON.stringify(embedding) : null,
      })
      .select("id, content")
      .single();

    if (error || !idea) continue;
    stored.push(idea);

    if (embedding) {
      linked += await linkIdea(supabase, userId, idea.id, embedding);
    }
  }

  return { ideas: stored, linked, embeddingsAvailable };
}

/** Find semantically similar ideas and create links for anything above threshold. */
async function linkIdea(
  supabase: SupabaseClient,
  userId: string,
  ideaId: string,
  embedding: number[]
): Promise<number> {
  const { data: matches } = await supabase.rpc("aik_match_ideas", {
    query_embedding: JSON.stringify(embedding),
    match_count: 10,
    exclude_id: ideaId,
  });

  if (!matches) return 0;
  let created = 0;

  for (const match of matches as { id: string; similarity: number }[]) {
    if (match.similarity < LINK_THRESHOLD) continue;
    // Canonical ordering so UNIQUE(idea_a_id, idea_b_id) dedupes both directions
    const [a, b] = [ideaId, match.id].sort();
    const { error } = await supabase.from("aik_idea_links").upsert(
      {
        user_id: userId,
        idea_a_id: a,
        idea_b_id: b,
        strength: Math.round(match.similarity * 100) / 100,
        reason: `Semantic similarity (cosine ${match.similarity.toFixed(2)})`,
      },
      { onConflict: "idea_a_id,idea_b_id", ignoreDuplicates: true }
    );
    if (!error) created++;
  }
  return created;
}
