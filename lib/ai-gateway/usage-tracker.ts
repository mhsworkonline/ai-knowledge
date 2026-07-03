import type { SupabaseClient } from "@supabase/supabase-js";

export interface UsageRecord {
  provider: string;
  model: string;
  task: string;
  tokensUsed: number;
  estimatedCost: number;
  latencyMs: number;
  success: boolean;
}

export async function logUsage(
  supabase: SupabaseClient,
  userId: string,
  record: UsageRecord
): Promise<void> {
  const { error } = await supabase.from("aik_ai_usage").insert({
    user_id: userId,
    provider: record.provider,
    model: record.model,
    task: record.task,
    tokens_used: record.tokensUsed,
    estimated_cost: record.estimatedCost,
    latency_ms: record.latencyMs,
    success: record.success,
  });
  if (error) console.error("usage log failed:", error.message);
}
