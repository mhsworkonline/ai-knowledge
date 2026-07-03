import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/crypto";
import type { CallOptions, CallResult, ProviderConfig, ProviderName } from "./types";
import { normalizeEmbedding } from "./types";
import { getProvider } from "./providers/provider-factory";
import { withRetry } from "./retry";
import { cacheGet, cacheKey, cacheSet } from "./cache";
import { logUsage } from "./usage-tracker";

// The Gateway is the ONLY AI interface in the app. All routes create one via
// getGateway(supabase, userId) and call .call() / .embed() on it.

export class Gateway {
  constructor(
    private supabase: SupabaseClient,
    private userId: string,
    public config: ProviderConfig
  ) {}

  private credentialFor(name: ProviderName): string | undefined {
    // Ollama has no API key; its "credential" slot carries the base URL.
    if (name === "ollama") return this.config.ollamaBaseUrl;
    return this.config.apiKeys[name];
  }

  private estimateCost(name: ProviderName, model: string, result: CallResult): number {
    const info = getProvider(name).models.find((m) => m.id === model);
    if (!info) return 0;
    return (
      (result.inputTokens / 1000) * info.costPer1kInputTokens +
      (result.outputTokens / 1000) * info.costPer1kOutputTokens
    );
  }

  private async callProvider(
    name: ProviderName,
    model: string,
    task: string,
    prompt: string,
    opts?: CallOptions
  ): Promise<CallResult> {
    const provider = getProvider(name);
    const credential = this.credentialFor(name);
    const start = Date.now();
    try {
      const result = await withRetry(() => provider.call(prompt, model, credential, opts));
      await logUsage(this.supabase, this.userId, {
        provider: name,
        model,
        task,
        tokensUsed: result.inputTokens + result.outputTokens,
        estimatedCost: this.estimateCost(name, model, result),
        latencyMs: Date.now() - start,
        success: true,
      });
      return result;
    } catch (err) {
      await logUsage(this.supabase, this.userId, {
        provider: name,
        model,
        task,
        tokensUsed: 0,
        estimatedCost: 0,
        latencyMs: Date.now() - start,
        success: false,
      });
      throw err;
    }
  }

  /** Main entry point: primary provider with retry, then backup provider if configured. */
  async call(task: string, prompt: string, opts?: CallOptions): Promise<CallResult> {
    const { selectedProvider, selectedModel, backupProvider, backupModel } = this.config;

    const key = cacheKey(selectedProvider, selectedModel, prompt);
    const cached = cacheGet(key);
    if (cached) return cached;

    try {
      const result = await this.callProvider(selectedProvider, selectedModel, task, prompt, opts);
      cacheSet(key, result);
      return result;
    } catch (primaryError) {
      if (backupProvider && backupModel) {
        const result = await this.callProvider(backupProvider, backupModel, task, prompt, opts);
        return result;
      }
      throw primaryError;
    }
  }

  /**
   * Embedding, provider-agnostic: OpenAI if a key is stored, otherwise local Ollama.
   * Returns null when no embedding-capable provider is available — callers must
   * degrade gracefully (keyword search, skip auto-linking).
   */
  async embed(text: string): Promise<number[] | null> {
    const openaiKey = this.config.apiKeys.openai;
    if (openaiKey) {
      const openai = getProvider("openai");
      const vec = await withRetry(() => openai.embed!(text, openaiKey));
      if (vec) return normalizeEmbedding(vec);
    }
    try {
      const ollama = getProvider("ollama");
      const vec = await ollama.embed!(text, this.config.ollamaBaseUrl);
      if (vec) return normalizeEmbedding(vec);
    } catch {
      // Ollama not running — fine
    }
    return null;
  }
}

const DEFAULT_CONFIG: ProviderConfig = {
  selectedProvider: "groq",
  selectedModel: "llama-3.3-70b-versatile",
  backupProvider: null,
  backupModel: null,
  apiKeys: {},
  ollamaBaseUrl: "http://localhost:11434",
};

export async function loadProviderConfig(
  supabase: SupabaseClient,
  userId: string
): Promise<ProviderConfig> {
  const { data } = await supabase
    .from("aik_provider_config")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data) return { ...DEFAULT_CONFIG };

  const apiKeys: ProviderConfig["apiKeys"] = {};
  const encrypted = (data.api_keys_encrypted ?? {}) as Record<string, string>;
  for (const [provider, value] of Object.entries(encrypted)) {
    try {
      apiKeys[provider as ProviderName] = decrypt(value);
    } catch {
      // key encrypted with an old APP_ENCRYPTION_KEY — skip it
    }
  }

  return {
    selectedProvider: data.selected_provider,
    selectedModel: data.selected_model,
    backupProvider: data.backup_provider ?? null,
    backupModel: data.backup_model ?? null,
    apiKeys,
    ollamaBaseUrl: data.ollama_base_url || "http://localhost:11434",
  };
}

export async function getGateway(supabase: SupabaseClient, userId: string): Promise<Gateway> {
  const config = await loadProviderConfig(supabase, userId);
  return new Gateway(supabase, userId, config);
}
