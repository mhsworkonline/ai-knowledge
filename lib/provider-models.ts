// Plain data module — safe to import from client components.
// Keep in sync with lib/ai-gateway/providers/*.

export const PROVIDER_MODELS: Record<string, { id: string; name: string }[]> = {
  groq: [
    { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B" },
    { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B (fast)" },
  ],
  anthropic: [
    { id: "claude-opus-4-8", name: "Claude Opus 4.8" },
    { id: "claude-sonnet-5", name: "Claude Sonnet 5" },
    { id: "claude-haiku-4-5", name: "Claude Haiku 4.5" },
  ],
  openai: [
    { id: "gpt-4o", name: "GPT-4o" },
    { id: "gpt-4o-mini", name: "GPT-4o mini" },
  ],
  ollama: [
    { id: "llama3.2", name: "Llama 3.2 (local)" },
    { id: "qwen2.5", name: "Qwen 2.5 (local)" },
    { id: "mistral", name: "Mistral (local)" },
  ],
};

export const PROVIDER_LABELS: Record<string, string> = {
  groq: "Groq (free tier)",
  anthropic: "Anthropic",
  openai: "OpenAI",
  ollama: "Ollama (local, zero cost)",
};
