import crypto from "crypto";
import type { CallResult } from "./types";

// Simple in-memory cache for identical prompts. Survives per server process only.
const TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_ENTRIES = 500;

const store = new Map<string, { value: CallResult; expires: number }>();

export function cacheKey(provider: string, model: string, prompt: string): string {
  return crypto.createHash("sha256").update(`${provider}|${model}|${prompt}`).digest("hex");
}

export function cacheGet(key: string): CallResult | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export function cacheSet(key: string, value: CallResult): void {
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  store.set(key, { value, expires: Date.now() + TTL_MS });
}
