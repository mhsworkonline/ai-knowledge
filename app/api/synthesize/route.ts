import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { getGateway } from "@/lib/ai-gateway/gateway";

export const maxDuration = 120;

export async function POST() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: ideas } = await supabase
    .from("aik_ideas")
    .select("content, type, created_at")
    .gte("created_at", weekAgo)
    .order("created_at", { ascending: false })
    .limit(100);

  if (!ideas || ideas.length < 3) {
    return NextResponse.json(
      { error: "Not enough ideas from the past 7 days to synthesize (need at least 3)" },
      { status: 422 }
    );
  }

  const list = ideas.map((i, n) => `${n + 1}. [${i.type}] ${i.content}`).join("\n");
  const prompt = `You are synthesizing a personal knowledge graph. Below are ideas captured over the past 7 days.

Write a concise markdown synthesis with these sections:
## Themes — the 2-4 dominant themes this week
## Connections — non-obvious relationships between ideas
## Contradictions — tensions or conflicting ideas, if any
## Suggested deep dives — 1-3 topics worth exploring next

Ideas:
${list}`;

  try {
    const gateway = await getGateway(supabase, user.id);
    const result = await gateway.call("synthesize", prompt, { maxTokens: 2048 });

    const { data: synthesis, error } = await supabase
      .from("aik_syntheses")
      .insert({ user_id: user.id, content: result.text, ideas_count: ideas.length })
      .select("id, content, ideas_count, created_at")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ synthesis });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Synthesis failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
