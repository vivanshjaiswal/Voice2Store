import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Circle, Loader2, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Completeness, Suggestion } from "@/types";
import { Group, applySuggestion } from "./common";
import type { TabProps } from "./common";

const QUICK = ["Make my website more attractive", "Change the theme to green", "Add a special offers section", "Make the contact button more visible", "Improve my business description"];

export function AssistantTab({ draft, update }: TabProps) {
  const [cmd, setCmd] = useState("");
  const [log, setLog] = useState<{ q: string; a: string; mock: boolean }[]>([]);
  const m = useMutation({
    mutationFn: (command: string) => apiPost<Suggestion>(`/websites/${draft.id}/assistant`, { command }),
    onSuccess: (s, command) => {
      const n = applySuggestion(update, s);
      setLog((l) => [...l, { q: command, a: s.message + (n ? " Review the preview, then Save." : ""), mock: s.ai_mode === "mock" }]);
      setCmd("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); if (cmd.trim().length >= 2) m.mutate(cmd.trim()); };

  return (
    <Group title="AI improvement assistant">
      <p className="text-xs text-muted-foreground">Ask for a change in plain words. The assistant only edits your website settings (text, colours, template, sections) — nothing is saved until you press Save.</p>
      <div className="flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button key={q} type="button" disabled={m.isPending} onClick={() => m.mutate(q)} className="rounded-full border bg-white px-3 py-1 text-xs transition-colors hover:border-brand hover:text-brand disabled:opacity-50" data-testid={`assistant-quick-${QUICK.indexOf(q)}`}>{q}</button>
        ))}
      </div>
      {log.length > 0 && (
        <ul className="space-y-3 rounded-lg bg-slate-50 p-3 text-sm" data-testid="assistant-log">
          {log.map((l, i) => (
            <li key={i}>
              <p className="font-medium">You: {l.q}</p>
              <p className="mt-0.5 flex gap-1.5 text-muted-foreground"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-brand" />{l.a}{l.mock && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] text-amber-900">mock</span>}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <Input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="e.g. Make the heading friendlier in Hinglish" maxLength={300} data-testid="assistant-command-input" />
        <Button type="submit" disabled={m.isPending || cmd.trim().length < 2} data-testid="assistant-send-button">{m.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}</Button>
      </form>
    </Group>
  );
}

export function CompletenessCard({ websiteId, dirty }: { websiteId: string; dirty: boolean }) {
  const { data } = useQuery({ queryKey: ["completeness", websiteId], queryFn: () => apiGet<Completeness>(`/websites/${websiteId}/completeness`) });
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const tone = data.score >= 80 ? "text-green-700" : data.score >= 50 ? "text-amber-700" : "text-red-700";
  return (
    <section className="rounded-xl border bg-white p-4" data-testid="completeness-card">
      <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="completeness-toggle">
        <span className={cn("font-heading text-2xl font-bold", tone)} data-testid="completeness-score">{data.score}%</span>
        <span className="flex-1">
          <span className="block text-sm font-semibold">Website readiness</span>
          <span className="block text-xs text-muted-foreground">Based on the details you've provided — not a search ranking.{dirty ? " Save to update." : ""}</span>
        </span>
        <span className="text-xs text-brand">{open ? "Hide" : "Details"}</span>
      </button>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-brand transition-[width] duration-500" style={{ width: `${data.score}%` }} /></div>
      {open && (
        <ul className="mt-3 space-y-2" data-testid="completeness-items">
          {data.items.map((i) => (
            <li key={i.key} className="flex gap-2 text-sm">
              {i.complete ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" /> : <Circle className="mt-0.5 size-4 shrink-0 text-slate-300" />}
              <span><span className="font-medium">{i.label}</span>{!i.complete && <span className="block text-xs text-muted-foreground">{i.tip}</span>}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
