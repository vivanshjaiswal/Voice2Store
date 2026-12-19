import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Globe, Loader2, Mic, Package, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AppHeader } from "@/components/AppHeader";
import { ApiError, apiDelete, apiGet, apiPost } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { CATEGORY_LABELS, TEMPLATE_LABELS, errorMessage, relativeTime, slugify } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Website, WebsiteSummary } from "@/types";

export default function Dashboard() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const [toDelete, setToDelete] = useState<WebsiteSummary | null>(null);
  const { data: sites, isLoading, isError, refetch } = useQuery({ queryKey: ["websites"], queryFn: () => apiGet<WebsiteSummary[]>("/websites") });

  const toggle = useMutation({
    mutationFn: (s: WebsiteSummary) => s.status === "published"
      ? apiPost<Website>(`/websites/${s.id}/unpublish`)
      : apiPost<Website>(`/websites/${s.id}/publish`, { slug: s.slug ?? slugify(s.name) }),
    onSuccess: (w) => {
      toast.success(w.status === "published" ? `Published at /s/${w.slug}` : "Website unpublished. It's private again.");
      queryClient.invalidateQueries({ queryKey: ["websites"] });
    },
    onError: (e, s) => {
      if (e instanceof ApiError && (e.status === 409 || e.status === 422)) {
        toast.info("Choose a web address to publish.");
        navigate(`/editor/${s.id}?publish=1`);
      } else toast.error(errorMessage(e));
    },
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/websites/${id}`),
    onSuccess: () => { toast.success("Website deleted"); setToDelete(null); queryClient.invalidateQueries({ queryKey: ["websites"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const published = sites?.filter((s) => s.status === "published").length ?? 0;

  return (
    <div className="workspace min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-muted-foreground">Namaste{me ? `, ${me.name.split(" ")[0]}` : ""}</p>
            <h1 className="mt-1 text-3xl font-bold" data-testid="dashboard-title">Your websites</h1>
            {sites && sites.length > 0 && (
              <p className="mt-1 text-sm text-muted-foreground" data-testid="dashboard-summary">{sites.length} website{sites.length > 1 ? "s" : ""} · {published} published</p>
            )}
          </div>
          <Link to="/builder" className={cn(buttonVariants({ size: "lg" }), "h-11 bg-brand text-white hover:bg-brand/90")} data-testid="dashboard-create-button">
            <Mic className="size-4" /> Create new website
          </Link>
        </div>

        <section className="mt-8" aria-live="polite">
          {isLoading && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}</div>}
          {isError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800" data-testid="dashboard-error">
              Couldn't load your websites. <button className="font-semibold underline" onClick={() => refetch()} data-testid="dashboard-retry-button">Try again</button>
            </div>
          )}
          {sites && sites.length === 0 && (
            <div className="grid gap-8 rounded-2xl border-2 border-dashed bg-white p-10 md:grid-cols-[1fr_auto] md:items-center" data-testid="dashboard-empty-state">
              <div>
                <h2 className="text-2xl font-bold">Apni pehli website banayein</h2>
                <p className="mt-2 max-w-lg text-muted-foreground">Tap the mic and describe your shop — name, what you sell, timings and phone number. The AI will ask for anything missing and build your site.</p>
              </div>
              <Link to="/builder" className={cn(buttonVariants({ size: "lg" }), "h-12 bg-brand px-6 text-white hover:bg-brand/90")} data-testid="dashboard-empty-create-button">
                <Mic className="size-4" /> Start with my voice
              </Link>
            </div>
          )}
          {sites && sites.length > 0 && (
            <ul className="grid gap-4">
              {sites.map((s) => (
                <li key={s.id} className="panel site-row flex flex-col gap-4 rounded-2xl border bg-white p-6 md:flex-row md:items-center" data-testid={`website-row-${s.id}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-heading text-lg font-semibold" data-testid="website-row-name">{s.name}</h3>
                      <Badge variant={s.status === "published" ? "default" : "secondary"} className={s.status === "published" ? "bg-green-700 text-white" : ""} data-testid="website-row-status">
                        {s.status === "published" ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span data-testid="website-row-category">{CATEGORY_LABELS[s.category] ?? s.category}</span>
                      <span>{TEMPLATE_LABELS[s.template]}</span>
                      <span className="inline-flex items-center gap-1"><Package className="size-3.5" />{s.product_count} products</span>
                      <span data-testid="website-row-updated">Updated {relativeTime(s.updated_at)}</span>
                      {s.status === "published" && s.slug && <a href={`/s/${s.slug}`} target="_blank" rel="noreferrer" className="font-mono text-brand hover:underline" data-testid="website-row-public-link">/s/{s.slug}</a>}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link to={s.status === "published" && s.slug ? `/s/${s.slug}` : `/preview/${s.id}`} target={s.status === "published" ? "_blank" : undefined} className={buttonVariants({ variant: "outline", size: "sm" })} data-testid="website-row-preview-button">
                      <Eye className="size-4" /> Preview
                    </Link>
                    <Link to={`/editor/${s.id}`} className={buttonVariants({ variant: "outline", size: "sm" })} data-testid="website-row-edit-button"><Pencil className="size-4" /> Edit</Link>
                    <Button size="sm" variant={s.status === "published" ? "secondary" : "default"} onClick={() => toggle.mutate(s)} disabled={toggle.isPending} data-testid="website-row-publish-toggle">
                      {toggle.isPending && toggle.variables?.id === s.id ? <Loader2 className="size-4 animate-spin" /> : <Globe className="size-4" />}
                      {s.status === "published" ? "Unpublish" : "Publish"}
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => setToDelete(s)} data-testid="website-row-delete-button">
                      <Trash2 className="size-4 text-red-600" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent data-testid="delete-website-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{toDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>This removes the website and all its products. Its public link will stop working. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="delete-website-cancel">Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => toDelete && del.mutate(toDelete.id)} data-testid="delete-website-confirm">
              {del.isPending && <Loader2 className="size-4 animate-spin" />} Delete website
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
