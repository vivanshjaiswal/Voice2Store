import type { ReactNode } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { apiPost } from "@/lib/api";
import { applyChange, errorMessage } from "@/lib/format";
import type { Suggestion, Website } from "@/types";

export type Updater = (fn: (w: Website) => Website) => void;
export interface TabProps { draft: Website; update: Updater }

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-heading text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function applySuggestion(update: Updater, s: Suggestion) {
  const entries = Object.entries(s.changes);
  if (entries.length) update((w) => entries.reduce((acc, [p, v]) => applyChange(acc, p, v), w));
  return entries.length;
}

/** "Regenerate" for one section. Suggestions land in the unsaved draft so the owner can review before saving. */
export function RegenerateButton({ websiteId, section, update, onDone, label = "Regenerate" }: {
  websiteId: string; section: "hero" | "about" | "products" | "theme" | "seo" | "contact"; update: Updater; onDone?: () => void; label?: string;
}) {
  const m = useMutation({
    mutationFn: () => apiPost<Suggestion>(`/websites/${websiteId}/regenerate`, { section }),
    onSuccess: (s) => {
      applySuggestion(update, s);
      toast.success(s.ai_mode === "mock" ? `${s.message} (demo mode — mock AI)` : s.message);
      onDone?.();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Button type="button" size="xs" variant="outline" onClick={() => m.mutate()} disabled={m.isPending} data-testid={`regenerate-${section}-button`}>
      {m.isPending ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />} {label}
    </Button>
  );
}
