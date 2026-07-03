import type { AIProvider, ProviderName } from "../types";
import { groqProvider } from "./groq";
import { anthropicProvider } from "./anthropic";
import { openaiProvider } from "./openai";
import { ollamaProvider } from "./ollama";

const providers: Record<ProviderName, AIProvider> = {
  groq: groqProvider,
  anthropic: anthropicProvider,
  openai: openaiProvider,
  ollama: ollamaProvider,
};

export function getProvider(name: ProviderName): AIProvider {
  const provider = providers[name];
  if (!provider) throw new Error(`Unknown provider: ${name}`);
  return provider;
}

export function allProviders(): AIProvider[] {
  return Object.values(providers);
}
