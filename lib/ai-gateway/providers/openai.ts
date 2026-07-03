import type { AIProvider, CallOptions, CallResult } from "../types";
import { ProviderHTTPError } from "../retry";

const BASE = "https://api.openai.com/v1";

export const openaiProvider: AIProvider = {
  name: "openai",
  models: [
    { id: "gpt-4o", name: "GPT-4o", costPer1kInputTokens: 0.0025, costPer1kOutputTokens: 0.01 },
    { id: "gpt-4o-mini", name: "GPT-4o mini", costPer1kInputTokens: 0.00015, costPer1kOutputTokens: 0.0006 },
  ],

  async call(prompt, model, apiKey, opts?: CallOptions): Promise<CallResult> {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: opts?.maxTokens ?? 4096,
        ...(opts?.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!res.ok) throw new ProviderHTTPError(res.status, `OpenAI: ${await res.text()}`);
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
    };
  },

  async embed(text, apiKey): Promise<number[] | null> {
    if (!apiKey) return null;
    const res = await fetch(`${BASE}/embeddings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: "text-embedding-3-small", input: text.slice(0, 8000) }),
    });
    if (!res.ok) throw new ProviderHTTPError(res.status, `OpenAI embeddings: ${await res.text()}`);
    const data = await res.json();
    return data.data?.[0]?.embedding ?? null;
  },

  async validateConfig(apiKey): Promise<boolean> {
    if (!apiKey) return false;
    const res = await fetch(`${BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    return res.ok;
  },
};
