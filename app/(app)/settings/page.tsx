import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "@/components/settings-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = createClient();

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const { data: usage } = await supabase
    .from("aik_ai_usage")
    .select("estimated_cost, latency_ms, success")
    .gte("created_at", monthStart.toISOString())
    .limit(5000);

  const rows = usage ?? [];
  const requests = rows.length;
  const cost = rows.reduce((sum, r) => sum + (r.estimated_cost ?? 0), 0);
  const okRows = rows.filter((r) => r.success);
  const avgLatency = okRows.length
    ? Math.round(okRows.reduce((sum, r) => sum + (r.latency_ms ?? 0), 0) / okRows.length)
    : 0;
  const successRate = requests ? ((okRows.length / requests) * 100).toFixed(1) : "100.0";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">Choose your AI provider — keys are AES-256 encrypted.</p>
      </div>

      <SettingsForm />

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Usage this month
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-2xl font-semibold text-slate-900">{requests}</p>
            <p className="text-xs text-slate-500">Requests</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-slate-900">${cost.toFixed(4)}</p>
            <p className="text-xs text-slate-500">Estimated cost</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-slate-900">
              {avgLatency >= 1000 ? `${(avgLatency / 1000).toFixed(1)}s` : `${avgLatency}ms`}
            </p>
            <p className="text-xs text-slate-500">Avg latency</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-slate-900">{successRate}%</p>
            <p className="text-xs text-slate-500">Success rate</p>
          </div>
        </div>
      </section>
    </div>
  );
}
