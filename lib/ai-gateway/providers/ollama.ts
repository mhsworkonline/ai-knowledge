import type { AIProvider, CallOptions, CallResult } from "../types";
import { ProviderHTTPError } from "../retry";

// Local Ollama — zero cost. Base URL is user-configurable (default http://localhost:11434).
// The gateway passes the base URL through the apiKey parameter slot for this provider.

export const ollamaProvider: AIProvider = {
  name: "ollama",
  models: [
    { id: "llama3.2", name: "Llama 3.2 (local)", costPer1kInputTokens: 0, costPer1kOutputTokens: 0 },
    { id: "qwen2.5", name: "Qwen 2.5 (local)", costPer1kInputTokens: 0, costPer1kOutputTokens: 0 },
    { id: "mistral", name: "Mistral (local)", costPer1kInputTokens: 0, costPer1kOutputTokens: 0 },
  ],

  async call(prompt, model, baseUrl, opts?: CallOptions): Promise<CallResult> {
    const base = baseUrl || "http://localhost:11434";
    const res = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        stream: false,
        ...(opts?.json ? { format: "json" } : {}),
      }),
    });
    if (!res.ok) throw new ProviderHTTPError(res.status, `Ollama: ${await res.text()}`);
    const data = await res.json();
    return {
      text: data.message?.content ?? "",
      inputTokens: data.prompt_eval_count ?? 0,
      outputTokens: data.eval_count ?? 0,
    };
  },

  async embed(text, baseUrl): Promise<number[] | null> {
    const base = baseUrl || "http://localhost:11434";
    const res = await fetch(`${base}/api/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "nomic-embed-text", prompt: text.slice(0, 8000) }),
    });
    if (!res.ok) return null; // model not pulled — treat as "no embeddings available"
    const data = await res.json();
    return Array.isArray(data.embedding) && data.embedding.length > 0 ? data.embedding : null;
  },

  async validateConfig(baseUrl): Promise<boolean> {
    try {
      const base = baseUrl || "http://localhost:11434";
      const res = await fetch(`${base}/api/tags`);
      return res.ok;
    } catch {
      return false;
    }
  },
};
