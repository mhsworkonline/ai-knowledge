export type ProviderName = "groq" | "anthropic" | "openai" | "ollama";

export interface ModelInfo {
  id: string;
  name: string;
  costPer1kInputTokens: number; // USD
  costPer1kOutputTokens: number; // USD
}

export interface CallOptions {
  maxTokens?: number;
  json?: boolean; // hint that the response should be JSON
}

export interface CallResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface AIProvider {
  name: ProviderName;
  models: ModelInfo[];
  /** Chat-style completion. apiKey is undefined for local providers (Ollama). */
  call(prompt: string, model: string, apiKey: string | undefined, opts?: CallOptions): Promise<CallResult>;
  /** Returns a 1536-dim embedding, or null if the provider has no embedding support. */
  embed?(text: string, apiKey: string | undefined): Promise<number[] | null>;
  /** Cheap connectivity/key check. */
  validateConfig(apiKey: string | undefined): Promise<boolean>;
}

export interface ProviderConfig {
  selectedProvider: ProviderName;
  selectedModel: string;
  backupProvider: ProviderName | null;
  backupModel: string | null;
  apiKeys: Partial<Record<ProviderName, string>>; // decrypted
  ollamaBaseUrl: string;
}

export const EMBEDDING_DIM = 1536;

/** Pad or truncate an embedding to the canonical dimension used by the schema. */
export function normalizeEmbedding(vec: number[]): number[] {
  if (vec.length === EMBEDDING_DIM) return vec;
  if (vec.length > EMBEDDING_DIM) return vec.slice(0, EMBEDDING_DIM);
  return [...vec, ...new Array(EMBEDDING_DIM - vec.length).fill(0)];
}
