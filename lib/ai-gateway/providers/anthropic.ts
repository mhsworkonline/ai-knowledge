import type { AIProvider, CallOptions, CallResult } from "../types";
import { ProviderHTTPError } from "../retry";

const BASE = "https://api.anthropic.com/v1";
const VERSION = "2023-06-01";

export const anthropicProvider: AIProvider = {
  name: "anthropic",
  models: [
    { id: "claude-opus-4-8", name: "Claude Opus 4.8", costPer1kInputTokens: 0.005, costPer1kOutputTokens: 0.025 },
    { id: "claude-sonnet-5", name: "Claude Sonnet 5", costPer1kInputTokens: 0.003, costPer1kOutputTokens: 0.015 },
    { id: "claude-haiku-4-5", name: "Claude Haiku 4.5", costPer1kInputTokens: 0.001, costPer1kOutputTokens: 0.005 },
  ],

  async call(prompt, model, apiKey, opts?: CallOptions): Promise<CallResult> {
    const res = await fetch(`${BASE}/messages`, {
      method: "POST",
      headers: {
        "x-api-key": apiKey ?? "",
        "anthropic-version": VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: opts?.maxTokens ?? 4096,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new ProviderHTTPError(res.status, `Anthropic: ${await res.text()}`);
    const data = await res.json();
    if (data.stop_reason === "refusal") {
      throw new Error("Anthropic declined the request (refusal)");
    }
    const text = (data.content ?? [])
      .filter((b: { type: string }) => b.type === "text")
      .map((b: { text: string }) => b.text)
      .join("");
    return {
      text,
      inputTokens: data.usage?.input_tokens ?? 0,
      outputTokens: data.usage?.output_tokens ?? 0,
    };
  },

  async validateConfig(apiKey): Promise<boolean> {
    if (!apiKey) return false;
    const res = await fetch(`${BASE}/models`, {
      headers: { "x-api-key": apiKey, "anthropic-version": VERSION },
    });
    return res.ok;
  },
};
