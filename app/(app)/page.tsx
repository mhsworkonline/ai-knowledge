import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, Link2 as LinkIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { QuickCapture } from "@/components/quick-capture";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const supabase = createClient();

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [{ data: todaySources }, { data: topLinks }, { data: latestSynthesis }] =
    await Promise.all([
      supabase
        .from("aik_sources")
        .select("id, type, title, created_at, aik_ideas(count)")
        .gte("created_at", todayStart.toISOString())
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("aik_idea_links")
        .select("strength, reason, a:aik_ideas!aik_idea_links_idea_a_id_fkey(content), b:aik_ideas!aik_idea_links_idea_b_id_fkey(content)")
        .order("strength", { ascending: false })
        .limit(5),
      supabase
        .from("aik_syntheses")
        .select("id, content, ideas_count, created_at")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Capture anything — ideas extract and link automatically.</p>
      </div>

      <QuickCapture />

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Today&apos;s Captures ({todaySources?.length ?? 0})
        </h2>
        {!todaySources?.length ? (
          <p className="text-sm text-slate-400">Nothing captured yet today — paste a URL above to start.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {todaySources.map((s) => {
              const ideaCount = (s.aik_ideas as unknown as { count: number }[])?.[0]?.count ?? 0;
              return (
                <li key={s.id} className="flex items-center justify-between py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{s.title}</p>
                    <p className="text-xs text-slate-400">
                      {s.type} · {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <span className="ml-3 shrink-0 rounded-full bg-accent-light px-2.5 py-0.5 text-xs font-medium text-accent-hover">
                    {ideaCount} idea{ideaCount === 1 ? "" : "s"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Top Connections
        </h2>
        {!topLinks?.length ? (
          <p className="text-sm text-slate-400">
            No connections yet. They appear automatically once related ideas exist (requires an
            embedding provider — OpenAI key or local Ollama).
          </p>
        ) : (
          <ul className="space-y-3">
            {topLinks.map((l, i) => {
              const a = (l.a as unknown as { content: string } | null)?.content ?? "";
              const b = (l.b as unknown as { content: string } | null)?.content ?? "";
              return (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <LinkIcon size={14} className="mt-1 shrink-0 text-accent" />
                  <p className="text-slate-700">
                    <span className="font-medium">{a.slice(0, 60)}</span>
                    <span className="mx-1 text-slate-400">↔</span>
                    <span className="font-medium">{b.slice(0, 60)}</span>
                    <span className="ml-2 text-xs text-slate-400">({l.strength})</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Latest Synthesis
          </h2>
          <Link href="/syntheses" className="flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover">
            View all <ArrowRight size={12} />
          </Link>
        </div>
        {!latestSynthesis ? (
          <p className="text-sm text-slate-400">
            No synthesis yet — trigger one from the Syntheses page once you have a few ideas.
          </p>
        ) : (
          <div>
            <p className="line-clamp-3 whitespace-pre-line text-sm text-slate-700">
              {latestSynthesis.content?.replace(/[#*]/g, "").slice(0, 300)}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              {latestSynthesis.ideas_count} ideas ·{" "}
              {formatDistanceToNow(new Date(latestSynthesis.created_at), { addSuffix: true })}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
