import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api-auth";
import { encrypt } from "@/lib/crypto";
import { getProvider } from "@/lib/ai-gateway/providers/provider-factory";

const providerEnum = z.enum(["groq", "anthropic", "openai", "ollama"]);

const schema = z.object({
  selectedProvider: providerEnum,
  selectedModel: z.string().min(1),
  backupProvider: providerEnum.nullable().optional(),
  backupModel: z.string().nullable().optional(),
  ollamaBaseUrl: z.string().url().optional(),
  // Only providers whose key the user changed are present here
  apiKeys: z.record(z.string(), z.string()).optional(),
});

export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const { data } = await supabase
    .from("aik_provider_config")
    .select("selected_provider, selected_model, backup_provider, backup_model, ollama_base_url, api_keys_encrypted")
    .eq("user_id", user.id)
    .maybeSingle();

  const encrypted = (data?.api_keys_encrypted ?? {}) as Record<string, string>;
  return NextResponse.json({
    selectedProvider: data?.selected_provider ?? "groq",
    selectedModel: data?.selected_model ?? "llama-3.3-70b-versatile",
    backupProvider: data?.backup_provider ?? null,
    backupModel: data?.backup_model ?? null,
    ollamaBaseUrl: data?.ollama_base_url ?? "http://localhost:11434",
    // Never send keys back — only which providers have one stored
    keysStored: Object.keys(encrypted),
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid settings", details: body.error.flatten() }, { status: 400 });
  }
  const input = body.data;

  // Validate model belongs to provider
  const validModels = getProvider(input.selectedProvider).models.map((m) => m.id);
  if (input.selectedProvider !== "ollama" && !validModels.includes(input.selectedModel)) {
    return NextResponse.json({ error: `Unknown model for ${input.selectedProvider}` }, { status: 400 });
  }

  // Merge new keys into the existing encrypted map
  const { data: existing } = await supabase
    .from("aik_provider_config")
    .select("api_keys_encrypted")
    .eq("user_id", user.id)
    .maybeSingle();
  const keys = { ...((existing?.api_keys_encrypted ?? {}) as Record<string, string>) };
  for (const [provider, key] of Object.entries(input.apiKeys ?? {})) {
    if (!providerEnum.safeParse(provider).success) continue;
    if (key.trim() === "") delete keys[provider];
    else keys[provider] = encrypt(key.trim());
  }

  const { error } = await supabase.from("aik_provider_config").upsert(
    {
      user_id: user.id,
      selected_provider: input.selectedProvider,
      selected_model: input.selectedModel,
      backup_provider: input.backupProvider ?? null,
      backup_model: input.backupModel ?? null,
      ollama_base_url: input.ollamaBaseUrl ?? "http://localhost:11434",
      api_keys_encrypted: keys,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, keysStored: Object.keys(keys) });
}
