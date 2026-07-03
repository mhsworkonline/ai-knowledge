import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api-auth";
import { getGateway } from "@/lib/ai-gateway/gateway";
import { processSource } from "@/lib/knowledge/pipeline";
import { fetchUrlContent } from "@/lib/knowledge/fetch-url";

export const maxDuration = 120;

const schema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("url"), url: z.string().url() }),
  z.object({ type: z.literal("text"), title: z.string().optional(), content: z.string().min(20) }),
  z.object({ type: z.literal("idea"), content: z.string().min(3) }),
]);

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid request", details: body.error.flatten() }, { status: 400 });
  }
  const input = body.data;

  try {
    let title: string;
    let content: string;
    let url: string | null = null;

    if (input.type === "url") {
      const fetched = await fetchUrlContent(input.url);
      title = fetched.title;
      content = fetched.content;
      url = input.url;
    } else if (input.type === "text") {
      content = input.content;
      title = input.title?.trim() || content.slice(0, 80);
    } else {
      content = input.content;
      title = content.slice(0, 80);
    }

    const { data: source, error: sourceError } = await supabase
      .from("aik_sources")
      .insert({ user_id: user.id, type: input.type, title, url, content })
      .select("id, title")
      .single();

    if (sourceError) {
      const message = sourceError.code === "23505" ? "You already captured this URL" : sourceError.message;
      return NextResponse.json({ error: message }, { status: 409 });
    }

    const gateway = await getGateway(supabase, user.id);

    // A directly-typed idea IS the atomic idea — store it without extraction
    if (input.type === "idea") {
      const embedding = await gateway.embed(content).catch(() => null);
      const { data: idea } = await supabase
        .from("aik_ideas")
        .insert({
          user_id: user.id,
          source_id: source.id,
          content,
          confidence: 1,
          type: "insight",
          embedding: embedding ? JSON.stringify(embedding) : null,
        })
        .select("id, content")
        .single();
      return NextResponse.json({ source, ideas: idea ? [idea] : [], linked: 0 });
    }

    const result = await processSource(supabase, gateway, user.id, source.id, title, content);
    return NextResponse.json({ source, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Capture failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
