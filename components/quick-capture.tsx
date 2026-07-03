"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, FileText, StickyNote, Mic, Lightbulb, Loader2 } from "lucide-react";

type Tab = "url" | "text" | "idea" | "pdf" | "voice";

const tabs: { id: Tab; label: string; icon: typeof Link2 }[] = [
  { id: "url", label: "Paste URL", icon: Link2 },
  { id: "pdf", label: "Upload PDF", icon: FileText },
  { id: "text", label: "Paste Text", icon: StickyNote },
  { id: "voice", label: "Voice Note", icon: Mic },
  { id: "idea", label: "Write Idea", icon: Lightbulb },
];

export function QuickCapture() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("url");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  async function handleResponse(res: Response) {
    const data = await res.json();
    if (!res.ok) {
      setMessage({ ok: false, text: data.error ?? "Something went wrong" });
      return;
    }
    const n = data.ideas?.length ?? 0;
    const links = data.linked ?? 0;
    let text = `Captured "${data.source?.title ?? "item"}" — ${n} idea${n === 1 ? "" : "s"} extracted`;
    if (links > 0) text += `, ${links} connection${links === 1 ? "" : "s"} found`;
    if (n > 0 && data.embeddingsAvailable === false) {
      text += " (no embedding provider — add an OpenAI key or run Ollama to enable auto-linking)";
    }
    setMessage({ ok: true, text });
    setUrl("");
    setText("");
    setTitle("");
    setIdea("");
    if (fileRef.current) fileRef.current.value = "";
    if (audioRef.current) audioRef.current.value = "";
    router.refresh();
  }

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      let res: Response;
      if (tab === "url") {
        res = await fetch("/api/capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "url", url }),
        });
      } else if (tab === "text") {
        res = await fetch("/api/capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "text", title: title || undefined, content: text }),
        });
      } else if (tab === "idea") {
        res = await fetch("/api/capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "idea", content: idea }),
        });
      } else {
        const input = tab === "pdf" ? fileRef.current : audioRef.current;
        const file = input?.files?.[0];
        if (!file) {
          setMessage({ ok: false, text: "Choose a file first" });
          setBusy(false);
          return;
        }
        const form = new FormData();
        form.append("file", file);
        res = await fetch(tab === "pdf" ? "/api/capture/pdf" : "/api/capture/voice", {
          method: "POST",
          body: form,
        });
      }
      await handleResponse(res);
    } catch {
      setMessage({ ok: false, text: "Network error — try again" });
    }
    setBusy(false);
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
        Quick Capture
      </h2>

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setMessage(null);
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              tab === id
                ? "border-accent bg-accent-light/60 text-accent-hover"
                : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {tab === "url" && (
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/article" className={inputClass} />
        )}
        {tab === "text" && (
          <>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" className={inputClass} />
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Paste any text worth remembering…" className={inputClass} />
          </>
        )}
        {tab === "idea" && (
          <textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={2} placeholder="One atomic idea, in your own words…" className={inputClass} />
        )}
        {tab === "pdf" && <input ref={fileRef} type="file" accept=".pdf" className="text-sm text-slate-600" />}
        {tab === "voice" && (
          <div>
            <input ref={audioRef} type="file" accept="audio/*" className="text-sm text-slate-600" />
            <p className="mt-1 text-xs text-slate-400">Transcribed with Groq Whisper (needs a Groq key in Settings)</p>
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            onClick={submit}
            disabled={busy}
            className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition hover:bg-accent-hover disabled:opacity-50"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {busy ? "Extracting ideas…" : "Capture"}
          </button>
          {message && (
            <p className={`text-xs ${message.ok ? "text-teal-700" : "text-red-600"}`}>{message.text}</p>
          )}
        </div>
      </div>
    </div>
  );
}
