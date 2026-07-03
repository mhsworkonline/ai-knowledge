"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { PROVIDER_LABELS, PROVIDER_MODELS } from "@/lib/provider-models";

const PROVIDERS = ["groq", "anthropic", "openai", "ollama"] as const;
type Provider = (typeof PROVIDERS)[number];

export function SettingsForm() {
  const [loaded, setLoaded] = useState(false);
  const [provider, setProvider] = useState<Provider>("groq");
  const [model, setModel] = useState("llama-3.3-70b-versatile");
  const [backupProvider, setBackupProvider] = useState<string>("");
  const [backupModel, setBackupModel] = useState<string>("");
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [keysStored, setKeysStored] = useState<string[]>([]);
  const [keyInput, setKeyInput] = useState("");
  const [openaiKeyInput, setOpenaiKeyInput] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setProvider(data.selectedProvider);
        setModel(data.selectedModel);
        setBackupProvider(data.backupProvider ?? "");
        setBackupModel(data.backupModel ?? "");
        setOllamaUrl(data.ollamaBaseUrl);
        setKeysStored(data.keysStored ?? []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  function changeProvider(p: Provider) {
    setProvider(p);
    setModel(PROVIDER_MODELS[p][0].id);
    setKeyInput("");
    setTestResult(null);
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey: keyInput || undefined,
          ollamaBaseUrl: provider === "ollama" ? ollamaUrl : undefined,
        }),
      });
      setTestResult(await res.json());
    } catch {
      setTestResult({ ok: false, error: "Network error" });
    }
    setTesting(false);
  }

  async function save() {
    setSaving(true);
    setSavedMsg(null);
    const apiKeys: Record<string, string> = {};
    if (provider !== "ollama" && keyInput.trim()) apiKeys[provider] = keyInput.trim();
    if (openaiKeyInput.trim()) apiKeys.openai = openaiKeyInput.trim();

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectedProvider: provider,
          selectedModel: model,
          backupProvider: backupProvider || null,
          backupModel: backupModel || null,
          ollamaBaseUrl: ollamaUrl,
          apiKeys,
        }),
      });
      const data = await res.json();
      if (!res.ok) setSavedMsg(`Error: ${data.error}`);
      else {
        setKeysStored(data.keysStored ?? []);
        setKeyInput("");
        setOpenaiKeyInput("");
        setSavedMsg("Settings saved");
      }
    } catch {
      setSavedMsg("Error: network failure");
    }
    setSaving(false);
  }

  if (!loaded) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-400 shadow-sm">
        <Loader2 size={14} className="animate-spin" /> Loading settings…
      </div>
    );
  }

  const selectClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
        AI Provider
      </h2>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PROVIDERS.map((p) => (
          <button
            key={p}
            onClick={() => changeProvider(p)}
            className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
              provider === p
                ? "border-accent bg-accent-light/60 text-accent-hover"
                : "border-slate-200 text-slate-600 hover:border-slate-300"
            }`}
          >
            {PROVIDER_LABELS[p]}
            {p !== "ollama" && keysStored.includes(p) && (
              <span className="mt-0.5 block text-[10px] text-teal-600">key stored ✓</span>
            )}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Model</label>
          <select value={model} onChange={(e) => setModel(e.target.value)} className={selectClass}>
            {PROVIDER_MODELS[provider].map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {provider === "ollama" && (
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="or type any local model name"
              className={`${selectClass} mt-2`}
            />
          )}
        </div>

        {provider === "ollama" ? (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Ollama base URL</label>
            <input value={ollamaUrl} onChange={(e) => setOllamaUrl(e.target.value)} className={selectClass} />
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              API key {keysStored.includes(provider) && <span className="text-teal-600">(stored — leave blank to keep)</span>}
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={keysStored.includes(provider) ? "••••••••••••••••" : `Paste your ${PROVIDER_LABELS[provider]} key`}
              className={selectClass}
            />
          </div>
        )}

        {provider !== "openai" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              OpenAI key for embeddings (optional{keysStored.includes("openai") ? ", stored ✓" : ""})
            </label>
            <input
              type="password"
              value={openaiKeyInput}
              onChange={(e) => setOpenaiKeyInput(e.target.value)}
              placeholder="Powers semantic search + auto-linking (or run Ollama locally instead)"
              className={selectClass}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Backup provider (optional)</label>
            <select
              value={backupProvider}
              onChange={(e) => {
                setBackupProvider(e.target.value);
                setBackupModel(e.target.value ? PROVIDER_MODELS[e.target.value][0].id : "");
              }}
              className={selectClass}
            >
              <option value="">None</option>
              {PROVIDERS.filter((p) => p !== provider).map((p) => (
                <option key={p} value={p}>
                  {PROVIDER_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
          {backupProvider && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Backup model</label>
              <select value={backupModel} onChange={(e) => setBackupModel(e.target.value)} className={selectClass}>
                {PROVIDER_MODELS[backupProvider].map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={test}
            disabled={testing}
            className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {testing && <Loader2 size={14} className="animate-spin" />}
            Test connection
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition hover:bg-accent-hover disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Save settings
          </button>

          {testResult &&
            (testResult.ok ? (
              <span className="flex items-center gap-1 text-xs font-medium text-teal-600">
                <CheckCircle2 size={14} /> Connected
              </span>
            ) : (
              <span className="flex items-center gap-1 text-xs font-medium text-red-600">
                <XCircle size={14} /> {testResult.error ?? "Failed"}
              </span>
            ))}
          {savedMsg && (
            <span className={`text-xs font-medium ${savedMsg.startsWith("Error") ? "text-red-600" : "text-teal-600"}`}>
              {savedMsg}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
