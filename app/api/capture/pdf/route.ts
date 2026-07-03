import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { getGateway } from "@/lib/ai-gateway/gateway";
import { processSource } from "@/lib/knowledge/pipeline";

export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ error: "Upload a PDF file in the 'file' field" }, { status: 400 });
  }
  if (file.size > 20 * 1024 * 1024) {
    return NextResponse.json({ error: "PDF too large (max 20 MB)" }, { status: 400 });
  }

  try {
    const { extractText } = await import("unpdf");
    const buffer = new Uint8Array(await file.arrayBuffer());
    const { text } = await extractText(buffer, { mergePages: true });
    const content = (Array.isArray(text) ? text.join("\n") : text).trim();

    if (content.length < 100) {
      return NextResponse.json(
        { error: "No extractable text found (scanned PDFs are not supported)" },
        { status: 422 }
      );
    }

    const title = file.name.replace(/\.pdf$/i, "");
    const { data: source, error: sourceError } = await supabase
      .from("aik_sources")
      .insert({ user_id: user.id, type: "pdf", title, content: content.slice(0, 50000) })
      .select("id, title")
      .single();
    if (sourceError) return NextResponse.json({ error: sourceError.message }, { status: 500 });

    const gateway = await getGateway(supabase, user.id);
    const result = await processSource(supabase, gateway, user.id, source.id, title, content);
    return NextResponse.json({ source, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "PDF processing failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
