import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api-auth";
import { loadProviderConfig } from "@/lib/ai-gateway/gateway";
import { getProvider } from "@/lib/ai-gateway/providers/provider-factory";

const schema = z.object({
  provider: z.enum(["groq", "anthropic", "openai", "ollama"]),
  // Key typed into the form but not yet saved; falls back to the stored key
  apiKey: z.string().optional(),
  ollamaBaseUrl: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { provider: name, apiKey, ollamaBaseUrl } = body.data;

  const config = await loadProviderConfig(supabase, user.id);
  const credential =
    name === "ollama"
      ? ollamaBaseUrl || config.ollamaBaseUrl
      : apiKey?.trim() || config.apiKeys[name];

  if (name !== "ollama" && !credential) {
    return NextResponse.json({ ok: false, error: "No API key provided or stored" });
  }

  try {
    const ok = await getProvider(name).validateConfig(credential);
    return NextResponse.json({
      ok,
      error: ok ? null : name === "ollama" ? "Ollama not reachable at that URL" : "Key was rejected by the provider",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return NextResponse.json({ ok: false, error: message });
  }
}
