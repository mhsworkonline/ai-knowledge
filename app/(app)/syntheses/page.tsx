import { formatDistanceToNow } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { SynthesizeButton } from "@/components/synthesize-button";

export const dynamic = "force-dynamic";

function renderMarkdown(md: string): string {
  // Minimal markdown -> HTML for synthesis output (headings, bold, lists)
  const escaped = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/^### (.*)$/gm, "<h2>$1</h2>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h2>$1</h2>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^[-*] (.*)$/gm, "<li>$1</li>")
    .replace(/(<li>[\s\S]*?<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
    .split(/\n{2,}/)
    .map((block) => (block.startsWith("<") ? block : `<p>${block.replace(/\n/g, "<br/>")}</p>`))
    .join("\n");
}

export default async function SynthesesPage() {
  const supabase = createClient();
  const { data: syntheses } = await supabase
    .from("aik_syntheses")
    .select("id, content, ideas_count, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Syntheses</h1>
          <p className="text-sm text-slate-500">
            AI-written summaries of what you learned in the past 7 days.
          </p>
        </div>
        <SynthesizeButton />
      </div>

      {!syntheses?.length ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
          No syntheses yet. Capture a few ideas, then click &quot;Synthesize this week&quot;.
        </p>
      ) : (
        <div className="space-y-4">
          {syntheses.map((s) => (
            <article key={s.id} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="mb-3 text-xs text-slate-400">
                {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })} · based on{" "}
                {s.ideas_count} ideas
              </p>
              <div
                className="prose-synthesis"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(s.content ?? "") }}
              />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
