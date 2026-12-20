import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Bot, Check, CircleDashed, Loader2, Mic, MicOff, Pencil, Send, SkipForward, Sparkles, Wand2 } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { BuilderProductsForm } from "@/components/builder/BuilderProductsForm";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { errorMessage, inr, time12 } from "@/lib/format";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { cn } from "@/lib/utils";
import type { BuilderSession, CollectedInfo, FieldStatus, Website } from "@/types";

const LANGS: Record<string, string> = { "en-IN": "English (India)", "hi-IN": "Hindi / Hinglish" };

function fieldValue(f: FieldStatus, c: CollectedInfo): string | null {
  switch (f.key) {
    case "name": return c.name;
    case "category": return c.category?.replace("_", " ") ?? null;
    case "phone": return c.phone;
    case "whatsapp": return c.whatsapp ?? (f.complete ? "No WhatsApp" : null);
    case "address": return [c.address, c.city && !c.address?.includes(c.city) ? c.city : null].filter(Boolean).join(", ") || null;
    case "hours": return c.hours_open && c.hours_close ? `${time12(c.hours_open)} – ${time12(c.hours_close)}` : null;
    case "holidays": return c.holidays.length ? c.holidays.join(", ") : f.complete ? "Open all days" : null;
    case "products": return c.products.length ? c.products.map((p) => p.name + (p.price != null ? ` (${inr(p.price)})` : "")).join(", ") : null;
    default: return null;
  }
}

export default function Builder() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("session");
  const [lang, setLang] = useState("hi-IN");
  const speech = useSpeechRecognition(lang);
  const [usedVoice, setUsedVoice] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  const { data: session } = useQuery({
    queryKey: ["builder", sessionId],
    queryFn: () => apiGet<BuilderSession>(`/builder/sessions/${sessionId}`),
    enabled: !!sessionId,
  });

  const setSession = (s: BuilderSession) => {
    queryClient.setQueryData(["builder", s.id], s);
    if (s.id !== sessionId) setParams({ session: s.id }, { replace: true });
  };

  const send = useMutation({
    mutationFn: async (text: string) => {
      const id = sessionId ?? (await apiPost<BuilderSession>("/builder/sessions")).id;
      return apiPost<BuilderSession>(`/builder/sessions/${id}/messages`, { text, source: usedVoice ? "voice" : "text" });
    },
    onSuccess: (s) => { setSession(s); speech.setFinalText(""); setUsedVoice(false); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const skip = useMutation({
    mutationFn: () => apiPost<BuilderSession>(`/builder/sessions/${sessionId}/skip`),
    onSuccess: setSession,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const generate = useMutation({
    mutationFn: () => apiPost<Website>(`/builder/sessions/${sessionId}/generate`),
    onSuccess: (w) => {
      queryClient.invalidateQueries({ queryKey: ["websites"] });
      toast.success("Your website is ready! Review it and publish when you're happy.");
      navigate(`/editor/${w.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  useEffect(() => { feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: "smooth" }); }, [session?.messages.length, send.isPending]);

  const text = speech.finalText + (speech.interim ? (speech.finalText ? " " : "") + speech.interim : "");
  const fields = session?.fields ?? [];
  const done = fields.filter((f) => f.complete || f.skipped).length;
  const current = fields.find((f) => f.key === session?.current_field);
  const canGenerate = session?.status === "ready";
  const messages = session?.messages ?? [{ role: "assistant" as const, content: "Namaste! Tell me about your shop — its name, what you sell, your timings and phone number. You can speak or type in English, Hindi or Hinglish.", source: null, at: "" }];

  const toggleMic = () => {
    if (speech.listening) speech.stop();
    else { speech.start(); setUsedVoice(true); }
  };
  const submit = () => {
    const t = text.trim();
    if (!t || send.isPending) return;
    if (speech.listening) speech.stop();
    send.mutate(t);
  };

  return (
    <div className="workspace min-h-screen bg-background">
      <AppHeader />
      {generate.isPending && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/70 backdrop-blur-sm" data-testid="builder-generating-overlay">
          <div className="rounded-2xl bg-white p-8 text-center shadow-xl">
            <Wand2 className="mx-auto size-8 animate-pulse text-brand" />
            <p className="mt-3 font-heading text-lg font-semibold">Building your website…</p>
            <p className="mt-1 text-sm text-muted-foreground">Writing content, picking a template and adding your products.</p>
          </div>
        </div>
      )}
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[1fr_340px]">
        <section className="panel flex min-h-[70vh] flex-col overflow-hidden rounded-2xl border bg-white">
          <div className="flex items-center gap-2 border-b px-5 py-3">
            <Bot className="size-5 text-brand" />
            <h1 className="font-heading font-semibold">AI business interview</h1>
            {session?.ai_mode === "mock" ? (
              <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900" title={session.ai_notice ?? ""} data-testid="builder-ai-mode-badge">Demo mode · mock AI</span>
            ) : (
              <span className="ml-auto rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-800" data-testid="builder-ai-mode-badge">Live AI</span>
            )}
          </div>
          {session?.ai_notice && <p className="flex items-center gap-2 bg-amber-50 px-5 py-2 text-xs text-amber-900" data-testid="builder-ai-notice"><AlertTriangle className="size-3.5" />{session.ai_notice}</p>}

          <div ref={feedRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-6" data-testid="builder-chat-feed" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "rounded-br-md bg-slate-900 text-white" : "rounded-bl-md bg-slate-100 text-slate-900")} data-testid={`builder-message-${m.role}`}>
                  {m.source === "voice" && <Mic className="mr-1 inline size-3 opacity-60" />}{m.content}
                </div>
              </div>
            ))}
            {send.isPending && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="builder-thinking"><Loader2 className="size-4 animate-spin" /> Understanding your shop…</div>
            )}
          </div>

          {current?.key === "products" && sessionId ? <div className="border-t bg-studio p-4 text-slate-100 sm:p-5" data-testid="builder-composer">
            <BuilderProductsForm sessionId={sessionId} products={session?.collected.products ?? []} onSaved={setSession} />
          </div> : <div className="border-t bg-studio p-4 text-slate-100 sm:p-5" data-testid="builder-composer">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button" onClick={toggleMic} disabled={!speech.supported || send.isPending}
                  aria-pressed={speech.listening} aria-label={speech.listening ? "Stop recording" : "Start recording"}
                  className={cn("relative grid size-20 place-items-center rounded-full transition-[transform,background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400 disabled:cursor-not-allowed disabled:opacity-40",
                    speech.listening ? "scale-105 bg-red-500" : "bg-brand hover:scale-105")}
                  data-testid="builder-mic-button"
                >
                  {speech.listening && <><span className="absolute inset-0 animate-mic-ring rounded-full bg-red-500" /><span className="absolute inset-0 animate-mic-ring rounded-full bg-red-500 [animation-delay:0.5s]" /></>}
                  {speech.supported ? <Mic className="relative size-8" /> : <MicOff className="relative size-8" />}
                </button>
                {speech.listening ? (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-red-300" data-testid="builder-recording-indicator">
                    <span className="size-2 animate-pulse rounded-full bg-red-500" /> Listening
                    <span className="ml-1 flex h-3 items-end gap-0.5">{[0, 1, 2, 3].map((i) => <span key={i} className="w-0.5 animate-wave rounded bg-sky-400" style={{ height: "100%", animationDelay: `${i * 0.15}s` }} />)}</span>
                  </span>
                ) : <span className="text-xs text-slate-400">{speech.supported ? "Tap to speak" : "Voice not supported"}</span>}
              </div>
              <div className="flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Select value={lang} onValueChange={(v: string) => setLang(v)}>
                    <SelectTrigger size="sm" className="w-44 border-slate-700 bg-slate-800 text-slate-100" data-testid="builder-language-select" aria-label="Speech language">
                      <SelectValue>{(v) => LANGS[v as string]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>{Object.entries(LANGS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                  {text && !speech.listening && (
                    <button type="button" onClick={() => textRef.current?.focus()} className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white" data-testid="builder-edit-transcript-button">
                      <Pencil className="size-3" /> Edit transcript
                    </button>
                  )}
                </div>
                <Textarea
                  ref={textRef}
                  value={text}
                  readOnly={speech.listening}
                  onChange={(e) => speech.setFinalText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(); }}
                  placeholder={current ? `Answer: ${current.label.toLowerCase()}…` : "e.g. Meri shop ka naam Sharma Electronics hai. Main mobiles aur laptops bechta hoon…"}
                  rows={3}
                  className="resize-none border-slate-700 bg-slate-800 text-slate-100 placeholder:text-slate-500"
                  aria-label="Transcript — speak or type, and edit before sending"
                  data-testid="builder-transcript-input"
                />
                {speech.error && <p className="mt-2 text-xs text-amber-300" role="alert" data-testid="builder-speech-error">{speech.error}</p>}
                {!speech.supported && <p className="mt-2 text-xs text-slate-400" data-testid="builder-voice-unsupported">Voice input works in Chrome and Edge. In this browser, please type your answer.</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button type="button" onClick={submit} disabled={!text.trim() || send.isPending} className="bg-white text-slate-900 hover:bg-slate-200" data-testid="builder-send-button">
                    {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send
                  </Button>
                  {current && !current.required && (
                    <Button type="button" variant="ghost" onClick={() => skip.mutate()} disabled={skip.isPending} className="text-slate-300 hover:bg-slate-800 hover:text-white" data-testid="builder-skip-button">
                      <SkipForward className="size-4" /> Skip "{current.label}"
                    </Button>
                  )}
                  <span className="ml-auto hidden text-[11px] text-slate-500 sm:inline">Ctrl + Enter to send</span>
                </div>
              </div>
            </div>
          </div>}
        </section>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl border bg-white p-5" data-testid="builder-progress">
            <div className="flex items-baseline justify-between">
              <h2 className="font-heading font-semibold">Information collected</h2>
              <span className="text-sm text-muted-foreground" data-testid="builder-progress-count">{done}/{fields.length || 8}</span>
            </div>
            <Progress value={fields.length ? (done / fields.length) * 100 : 0} className="mt-3" />
            <ul className="mt-4 space-y-3">
              {(fields.length ? fields : PLACEHOLDER_FIELDS).map((f) => {
                const val = session ? fieldValue(f, session.collected) : null;
                return (
                  <li key={f.key} className={cn("flex gap-3 rounded-lg p-2 transition-colors", session?.current_field === f.key && "bg-accent")} data-testid={`builder-field-${f.key}`}>
                    {f.complete ? <Check className="mt-0.5 size-4 shrink-0 text-green-600" /> : f.skipped ? <SkipForward className="mt-0.5 size-4 shrink-0 text-slate-400" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-slate-300" />}
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">{f.label} {f.required ? <span className="text-xs font-normal text-red-600">required</span> : <span className="text-xs font-normal text-muted-foreground">optional</span>}</p>
                      {val ? <p className="truncate text-muted-foreground" title={val}>{val}</p> : <p className="text-xs text-muted-foreground">{f.skipped ? "Skipped" : f.why}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <Button onClick={() => generate.mutate()} disabled={!canGenerate || generate.isPending} className="h-12 w-full bg-brand text-base text-white hover:bg-brand/90" data-testid="builder-generate-button">
            <Sparkles className="size-4" /> Generate my website
          </Button>
          <p className="text-center text-xs text-muted-foreground" data-testid="builder-generate-hint">
            {canGenerate ? "Optional details can be added later in the editor." : "Shop name, type, products and phone are needed first."}
          </p>
        </aside>
      </main>
    </div>
  );
}

const PLACEHOLDER_FIELDS: FieldStatus[] = [
  ["name", "Shop name", true], ["category", "Business type", true], ["products", "Main products", true], ["phone", "Phone number", true],
  ["address", "Shop address", false], ["hours", "Opening hours", false], ["whatsapp", "WhatsApp number", false], ["holidays", "Weekly closing day", false],
].map(([key, label, required]) => ({ key: key as string, label: label as string, required: required as boolean, complete: false, skipped: false, why: "" }));
