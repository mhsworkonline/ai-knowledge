import { formatDistanceToNow } from "date-fns";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BrowsePage() {
  const supabase = createClient();

  const [{ data: sources }, { count: ideaCount }, { count: linkCount }] = await Promise.all([
    supabase
      .from("aik_sources")
      .select("id, type, title, url, created_at, aik_ideas(id, content, type, confidence)")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("aik_ideas").select("id", { count: "exact", head: true }),
    supabase.from("aik_idea_links").select("id", { count: "exact", head: true }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Browse</h1>
        <p className="text-sm text-slate-500">
          {sources?.length ?? 0} recent sources · {ideaCount ?? 0} ideas · {linkCount ?? 0} connections
        </p>
      </div>

      {!sources?.length ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
          Your library is empty. Capture something from the Dashboard.
        </p>
      ) : (
        <div className="space-y-4">
          {sources.map((s) => {
            const ideas = (s.aik_ideas ?? []) as { id: string; content: string; type: string; confidence: number }[];
            return (
              <details key={s.id} className="group rounded-xl border border-slate-200 bg-white shadow-sm">
                <summary className="flex cursor-pointer items-center justify-between px-5 py-3.5 [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{s.title}</p>
                    <p className="text-xs text-slate-400">
                      {s.type} · {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })}
                      {s.url && (
                        <>
                          {" · "}
                          <a href={s.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                            open link
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  <span className="ml-3 shrink-0 rounded-full bg-accent-light px-2.5 py-0.5 text-xs font-medium text-accent-hover">
                    {ideas.length} idea{ideas.length === 1 ? "" : "s"}
                  </span>
                </summary>
                <ul className="space-y-2 border-t border-slate-100 px-5 py-3">
                  {ideas.length === 0 && <li className="text-xs text-slate-400">No ideas extracted.</li>}
                  {ideas.map((i) => (
                    <li key={i.id} className="flex items-start gap-2 text-sm text-slate-700">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      <span>
                        {i.content}
                        <span className="ml-2 text-xs text-slate-400">
                          {i.type} · {(i.confidence * 100).toFixed(0)}%
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
