import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Bot, Brush, Eye, Globe, Loader2, Monitor, Package, RotateCcw, Save, Smartphone, Store, Type } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Storefront from "@/components/storefront/Storefront";
import { BusinessTab, ContentTab } from "@/components/editor/InfoTabs";
import { DesignTab } from "@/components/editor/DesignTab";
import { ProductsTab } from "@/components/editor/ProductsTab";
import { AssistantTab, CompletenessCard } from "@/components/editor/AssistantTab";
import { PublishDialog } from "@/components/editor/PublishDialog";
import { apiGet, apiPatch } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Product, Website } from "@/types";

const EDITABLE = ["template", "business", "hours", "content", "theme", "sections", "seo"] as const;
const snapshot = (w: Website) => JSON.stringify(EDITABLE.map((k) => w[k]));

export default function Editor() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const site = useQuery({ queryKey: ["website", id], queryFn: () => apiGet<Website>(`/websites/${id}`) });
  const prods = useQuery({ queryKey: ["products", id], queryFn: () => apiGet<Product[]>(`/websites/${id}/products`) });
  const [draft, setDraft] = useState<Website | null>(null);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [publishOpen, setPublishOpen] = useState(params.get("publish") === "1");

  if (site.data && (!draft || draft.id !== site.data.id)) setDraft(site.data);
  const saved = site.data;
  const dirty = !!(draft && saved && snapshot(draft) !== snapshot(saved));
  const update = useCallback((fn: (w: Website) => Website) => setDraft((d) => (d ? fn(d) : d)), []);

  const onSaved = (w: Website) => { queryClient.setQueryData(["website", id], w); setDraft(w); };
  const save = useMutation({
    mutationFn: (w: Website) => apiPatch<Website>(`/websites/${id}`, Object.fromEntries(EDITABLE.map((k) => [k, w[k]]))),
    onSuccess: (w) => {
      onSaved(w);
      queryClient.invalidateQueries({ queryKey: ["completeness", id] });
      queryClient.invalidateQueries({ queryKey: ["websites"] });
      toast.success(w.status === "published" ? "Saved — your public site is updated" : "Changes saved");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); if (draft && dirty && !save.isPending) save.mutate(draft); }
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onUnload); };
  }, [draft, dirty, save]);

  if (site.isError) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center" data-testid="editor-not-found">
        <div><p className="text-xl font-bold">Website not found</p><Link to="/dashboard" className={buttonVariants({ className: "mt-4" })}>Back to dashboard</Link></div>
      </div>
    );
  }
  if (!draft || !saved) {
    return <div className="grid h-screen grid-cols-[420px_1fr] gap-4 p-4"><Skeleton className="h-full" /><Skeleton className="h-full" /></div>;
  }
  const products = prods.data ?? [];

  return (
    <div className="workspace flex h-dvh flex-col bg-slate-100">
      <header className="flex flex-wrap items-center gap-2 border-b bg-white px-3 py-2 sm:gap-3 sm:px-4">
        <Link to="/dashboard" className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label="Back to dashboard" data-testid="editor-back-button"><ArrowLeft className="size-4" /></Link>
        <div className="min-w-0">
          <p className="truncate font-heading font-semibold" data-testid="editor-site-name">{saved.business.name}</p>
          <p className="text-xs text-muted-foreground">{saved.status === "published" ? <span className="text-green-700">● Published at /s/{saved.slug}</span> : "● Draft — private"}{saved.ai_mode === "mock" && " · generated in demo mode"}</p>
        </div>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", dirty ? "bg-amber-100 text-amber-900" : "bg-green-50 text-green-800")} data-testid="editor-save-status">
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden rounded-lg border bg-slate-50 p-0.5 md:flex" role="group" aria-label="Preview device">
            {(["mobile", "desktop"] as const).map((d) => (
              <button key={d} type="button" onClick={() => setDevice(d)} aria-pressed={device === d} data-testid={`editor-device-${d}`}
                className={cn("rounded-md px-2.5 py-1 text-xs font-medium transition-colors", device === d ? "bg-white shadow-sm" : "text-muted-foreground")}>
                {d === "mobile" ? <Smartphone className="inline size-3.5" /> : <Monitor className="inline size-3.5" />} <span className="ml-1 capitalize">{d}</span>
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setDraft(saved)} disabled={!dirty} data-testid="editor-reset-button"><RotateCcw className="size-4" /> Reset</Button>
          <Button size="sm" onClick={() => save.mutate(draft)} disabled={!dirty || save.isPending} data-testid="editor-save-button">
            {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save
          </Button>
          <Button size="sm" className="bg-brand text-white hover:bg-brand/90" onClick={() => setPublishOpen(true)} data-testid="editor-publish-button">
            <Globe className="size-4" /> {saved.status === "published" ? "Share" : "Publish"}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="min-h-0 overflow-y-auto border-r bg-white p-5 lg:w-[440px] lg:shrink-0" data-testid="editor-panel">
          <CompletenessCard websiteId={id} dirty={dirty} />
          <Tabs defaultValue="business" className="mt-4">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="business" data-testid="editor-tab-business"><Store className="size-3.5" /><span className="sr-only sm:not-sr-only">Info</span></TabsTrigger>
              <TabsTrigger value="content" data-testid="editor-tab-content"><Type className="size-3.5" /><span className="sr-only sm:not-sr-only">Text</span></TabsTrigger>
              <TabsTrigger value="design" data-testid="editor-tab-design"><Brush className="size-3.5" /><span className="sr-only sm:not-sr-only">Design</span></TabsTrigger>
              <TabsTrigger value="products" data-testid="editor-tab-products"><Package className="size-3.5" /><span className="sr-only sm:not-sr-only">Items</span></TabsTrigger>
              <TabsTrigger value="ai" data-testid="editor-tab-ai"><Bot className="size-3.5" /><span className="sr-only sm:not-sr-only">AI</span></TabsTrigger>
            </TabsList>
            <TabsContent value="business" className="mt-4"><BusinessTab draft={draft} update={update} /></TabsContent>
            <TabsContent value="content" className="mt-4"><ContentTab draft={draft} update={update} /></TabsContent>
            <TabsContent value="design" className="mt-4"><DesignTab draft={draft} update={update} /></TabsContent>
            <TabsContent value="products" className="mt-4"><ProductsTab website={draft} products={products} update={update} /></TabsContent>
            <TabsContent value="ai" className="mt-4"><AssistantTab draft={draft} update={update} /></TabsContent>
          </Tabs>
        </aside>

        <section className="flex min-h-[55vh] flex-1 lg:min-h-0 flex-col items-center overflow-hidden p-4" aria-label="Live preview">
          <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Eye className="size-3.5" /> Live preview — this is exactly what visitors will see{dirty ? " after you save" : ""}</p>
          <div className={cn("min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-white shadow-xl transition-[width,border-radius] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
            device === "mobile" ? "w-[390px] max-w-full rounded-[2rem] border-8 border-slate-900" : "w-full rounded-xl border")} data-testid="editor-preview-frame">
            <Storefront data={{ website: draft, products }} />
          </div>
        </section>
      </div>

      <PublishDialog key={String(publishOpen)} website={saved} dirty={dirty} open={publishOpen}
        onOpenChange={(o) => { setPublishOpen(o); if (!o && params.get("publish")) setParams({}, { replace: true }); }} onSaved={onSaved} />
    </div>
  );
}
