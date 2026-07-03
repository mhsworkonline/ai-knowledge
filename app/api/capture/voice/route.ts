import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { getGateway, loadProviderConfig } from "@/lib/ai-gateway/gateway";
import { groqTranscribe } from "@/lib/ai-gateway/providers/groq";
import { processSource } from "@/lib/knowledge/pipeline";

export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload an audio file in the 'file' field" }, { status: 400 });
  }
  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: "Audio too large (max 25 MB)" }, { status: 400 });
  }

  const config = await loadProviderConfig(supabase, user.id);
  const groqKey = config.apiKeys.groq;
  if (!groqKey) {
    return NextResponse.json(
      { error: "Voice transcription needs a Groq API key — add one in Settings" },
      { status: 422 }
    );
  }

  try {
    const content = (await groqTranscribe(file, file.name, groqKey)).trim();
    if (content.length < 10) {
      return NextResponse.json({ error: "Transcription came back empty" }, { status: 422 });
    }

    const title = `Voice note: ${content.slice(0, 60)}`;
    const { data: source, error: sourceError } = await supabase
      .from("aik_sources")
      .insert({ user_id: user.id, type: "voice", title, content })
      .select("id, title")
      .single();
    if (sourceError) return NextResponse.json({ error: sourceError.message }, { status: 500 });

    const gateway = await getGateway(supabase, user.id);
    const result = await processSource(supabase, gateway, user.id, source.id, title, content);
    return NextResponse.json({ source, transcript: content, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Voice processing failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
