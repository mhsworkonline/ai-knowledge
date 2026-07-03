import type { AIProvider, CallOptions, CallResult } from "../types";
import { ProviderHTTPError } from "../retry";

const BASE = "https://api.groq.com/openai/v1";

export const groqProvider: AIProvider = {
  name: "groq",
  models: [
    { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B", costPer1kInputTokens: 0.00059, costPer1kOutputTokens: 0.00079 },
    { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B (fast)", costPer1kInputTokens: 0.00005, costPer1kOutputTokens: 0.00008 },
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
    if (!res.ok) throw new ProviderHTTPError(res.status, `Groq: ${await res.text()}`);
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
    };
  },

  async validateConfig(apiKey): Promise<boolean> {
    if (!apiKey) return false;
    const res = await fetch(`${BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    return res.ok;
  },
};

/** Transcribe audio via Groq Whisper. Used by the voice capture route. */
export async function groqTranscribe(audio: Blob, filename: string, apiKey: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", "whisper-large-v3");
  const res = await fetch(`${BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) throw new ProviderHTTPError(res.status, `Groq Whisper: ${await res.text()}`);
  const data = await res.json();
  return data.text ?? "";
}
